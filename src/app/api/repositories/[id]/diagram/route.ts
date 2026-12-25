import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { generateDiagram } from "@/lib/gemini/diagram";
import { sameOrigin } from "@/lib/security/origin";
import { createAiRateLimiter } from "@/lib/security/aiRateLimit";
import { clientRateLimitAddress } from "@/lib/security/clientAddress";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { isSnapshotStale } from "@/lib/snapshot";
import { loadPublishedDiagram } from "@/lib/gitdiagram/published";
import { getEnv } from "@/lib/env";
import { diagramArtifactSchema } from "@/schemas/ai/diagramArtifact";
import type { DiagramExplanation } from "@/schemas/ai/diagram";
import { repositorySchema } from "@/schemas/repository";

const shared = globalThis as typeof globalThis & {
  lunexaDiagramRateLimiter?: ReturnType<typeof createAiRateLimiter>;
};
const limited = (shared.lunexaDiagramRateLimiter ??= createAiRateLimiter());
const idSchema = z.string().regex(/^\d{1,20}$/);
const requestSchema = z
  .object({ consent: z.boolean(), source: z.literal("gitdiagram").optional() })
  .strict();

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

function generationFailure(error: unknown) {
  const noContext = error instanceof Error && error.message === "NO_CONTEXT";
  return {
    code: "DIAGRAM_ERROR",
    message: noContext
      ? "No matching source was found for a diagram."
      : "Could not generate a supported diagram. Try again.",
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
    const { id } = await params;
    if (!idSchema.safeParse(id).success)
      return errorResponse("INVALID_ID", "Invalid repository ID.", 400);
    try {
      const [rawRepo, rawArtifact] = await Promise.all([
        storage.get<unknown>("repos", id),
        storage.get<unknown>(`repos/${id}/artifacts`, "diagram"),
      ]);
      if (rawRepo === null)
        return errorResponse("NOT_FOUND", "Repository not found.", 404);
      const repo = repositorySchema.parse(rawRepo);
      if (rawArtifact === null)
        return Response.json({ artifact: null, stale: false });
      const artifact = diagramArtifactSchema.parse(rawArtifact);
      return Response.json({
        artifact,
        stale: isSnapshotStale(artifact, repo),
      });
    } catch {
      return errorResponse(
        "STORAGE_ERROR",
        "Could not load the saved diagram.",
        500,
      );
    }
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage, scope) => {
    const { id } = await params;
    if (!idSchema.safeParse(id).success)
      return errorResponse("INVALID_ID", "Invalid repository ID.", 400);
    if (!sameOrigin(request))
      return errorResponse(
        "INVALID_ORIGIN",
        "Request origin is not allowed.",
        403,
      );

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    const input = requestSchema.safeParse(body);
    if (!input.success)
      return errorResponse("INVALID_BODY", "Invalid diagram request.", 400);

    if (
      limited(`ip:${clientRateLimitAddress(request)}`, scope ? 50 : 5) ||
      (scope !== undefined && limited(`workspace:${scope}`, 5))
    )
      return errorResponse(
        "AI_RATE_LIMITED",
        "Too many requests. Wait a minute and try again.",
        429,
      );

    let repo: z.infer<typeof repositorySchema>;
    try {
      const raw = await storage.get<unknown>("repos", id);
      if (raw === null)
        return errorResponse("NOT_FOUND", "Repository not found.", 404);
      repo = repositorySchema.parse(raw);
    } catch {
      return errorResponse(
        "STORAGE_ERROR",
        "Could not read the repository source.",
        500,
      );
    }
    if (input.data.source === "gitdiagram") {
      if (
        repo.isPrivate ||
        (repo.branch ?? repo.defaultBranch) !== repo.defaultBranch
      )
        return errorResponse(
          "REFERENCE_NOT_SUPPORTED",
          "Published layouts are available for public default branches.",
          400,
        );
      try {
        const reference = await loadPublishedDiagram(
          repo,
          AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
        );
        if (!reference)
          return errorResponse(
            "REFERENCE_NOT_FOUND",
            "No published layout is available for this repository.",
            404,
          );
        const artifact = diagramArtifactSchema.parse({
          ...reference,
          snapshotAt: repo.importedAt,
          snapshotKey: repo.snapshotKey,
        });
        request.signal.throwIfAborted();
        await storage.put(`repos/${id}/artifacts`, "diagram", artifact);
        return Response.json({ artifact });
      } catch {
        return errorResponse(
          "REFERENCE_UNAVAILABLE",
          "Could not load the published map. Try again.",
          502,
        );
      }
    }
    const env = getEnv();
    if (!env.geminiKey)
      return errorResponse(
        "AI_NOT_CONFIGURED",
        "Set GEMINI_API_KEY on the server to generate a diagram.",
        503,
      );
    if (repo.isPrivate && !input.data.consent)
      return errorResponse(
        "CONSENT_REQUIRED",
        "Consent is required before private repository source is sent to Gemini.",
        403,
      );

    const files = repo.files.flatMap((file) =>
      file.content === undefined
        ? []
        : [{ path: file.path, content: file.content }],
    );
    const client = new GoogleGenAI({ apiKey: env.geminiKey });
    const generationAbort = new AbortController();
    const signal = AbortSignal.any([
      request.signal,
      generationAbort.signal,
      AbortSignal.timeout(90_000),
    ]);
    const streamRequested =
      request.headers.get("accept")?.includes("text/event-stream") ?? false;

    async function createArtifact(
      onExplanation?: (claim: DiagramExplanation) => void,
    ) {
      const diagram = await generateDiagram(
        files,
        async ({ system, prompt, schema, signal: modelSignal, onChunk }) => {
          const config = {
            systemInstruction: system,
            responseMimeType: "application/json",
            responseJsonSchema: schema,
            maxOutputTokens: 16384,
            abortSignal: modelSignal,
          };
          if (onChunk) {
            const chunks = await client.models.generateContentStream({
              model: env.geminiModel,
              contents: prompt,
              config,
            });
            let output = "";
            for await (const chunk of chunks) {
              modelSignal?.throwIfAborted();
              output += chunk.text ?? "";
              onChunk(output);
            }
            return output;
          }
          const response = await client.models.generateContent({
            model: env.geminiModel,
            contents: prompt,
            config,
          });
          return response.text ?? "";
        },
        signal,
        onExplanation,
      );
      signal.throwIfAborted();
      const artifact = diagramArtifactSchema.parse({
        snapshotAt: repo.importedAt,
        ...(repo.snapshotKey ? { snapshotKey: repo.snapshotKey } : {}),
        generatedAt: new Date().toISOString(),
        diagram,
      });
      await storage.put(`repos/${id}/artifacts`, "diagram", artifact);
      return artifact;
    }

    if (!streamRequested) {
      try {
        return Response.json({ artifact: await createArtifact() });
      } catch (error) {
        const failure = generationFailure(error);
        return errorResponse(failure.code, failure.message, 502);
      }
    }

    const encoder = new TextEncoder();
    let cancelled = false;
    let task: Promise<void> | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: string, data: unknown) => {
          if (!cancelled)
            controller.enqueue(
              encoder.encode(
                `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
              ),
            );
        };
        task = (async () => {
          try {
            send("status", {
              message: "Reading source and building the architecture.",
            });
            const artifact = await createArtifact((explanation) =>
              send("explanation", { explanation }),
            );
            send("diagram", { artifact });
          } catch (error) {
            if (!cancelled) {
              const failure = generationFailure(error);
              send("error", { error: failure });
            }
          } finally {
            if (!cancelled) controller.close();
          }
        })();
      },
      cancel() {
        cancelled = true;
        generationAbort.abort();
        return task;
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  });
}
