import { GoogleGenAI } from "@google/genai";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { answerQuestion, streamedClaims } from "@/lib/gemini/answer";
import type { Answer } from "@/schemas/ai/answer";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { sameOrigin } from "@/lib/security/origin";
import { createAiRateLimiter } from "@/lib/security/aiRateLimit";
import { clientRateLimitAddress } from "@/lib/security/clientAddress";
import { isSnapshotStale } from "@/lib/snapshot";
import {
  conversationSchema,
  sourceReferenceSchema,
  type Conversation,
} from "@/schemas/ai/conversation";
import { repositorySchema } from "@/schemas/repository";

const askSchema = z
  .object({
    question: z.string().trim().min(1).max(2000),
    consent: z.boolean().optional(),
    sessionId: z.uuid().optional(),
    reference: sourceReferenceSchema.optional(),
  })
  .strict();
const requestSchema = z.union([askSchema, z.object({
  operation: z.literal("regenerate"),
  sessionId: z.uuid(),
  expectedLastTurnId: z.uuid(),
  expectedLastTurnVersion: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1),
  consent: z.boolean().optional(),
}).strict()]);
const rateState = globalThis as typeof globalThis & {
  repolensAiRateLimiter?: ReturnType<typeof createAiRateLimiter>;
};
const rateLimited = (rateState.repolensAiRateLimiter ??= createAiRateLimiter());
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage, scope) => {
  const { id } = await params;
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  if (!sameOrigin(request))
    return Response.json(
      {
        error: {
          code: "INVALID_ORIGIN",
          message: "Request origin is not allowed.",
        },
      },
      { status: 403 },
    );
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "INVALID_BODY", message: "Enter a question." } },
      { status: 400 },
    );
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success)
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message: (() => {
            const data = z.record(z.string(),z.unknown()).safeParse(body).data;
            if (data?.operation === "regenerate") return "Reopen the conversation before regenerating.";
            if (typeof data?.question !== "string" || !data.question.trim()) return "Type a question first.";
            if (data.question.trim().length > 2000) return "Shorten your question to 2,000 characters.";
            if (!askSchema.shape.reference.safeParse(data.reference).success) return "Remove the invalid file reference and try again.";
            return "Invalid conversation request. Start a new chat.";
          })(),
        },
      },
      { status: 400 },
    );
  const input = parsed.data;
  const regenerating = "operation" in input;
  const env = getEnv();
  if (!env.geminiKey)
    return Response.json(
      {
        error: {
          code: "AI_NOT_CONFIGURED",
          message:
            "Add GEMINI_API_KEY to the server environment to use the assistant.",
        },
      },
      { status: 503 },
    );
  if (
    rateLimited(`ip:${clientRateLimitAddress(request)}`, scope ? 100 : 10) ||
    (scope !== undefined && rateLimited(`workspace:${scope}`, 10))
  )
    return Response.json(
      {
        error: {
          code: "AI_RATE_LIMITED",
          message: "Too many requests. Wait a minute and try again.",
        },
      },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  const release = input.sessionId ? acquireConversationLock(id, scope) : undefined;
  if (input.sessionId && !release)
    return Response.json(
      {
        error: {
          code: "BUSY",
          message: "Another conversation action is in progress.",
        },
      },
      { status: 409 },
    );
  const streaming =
    request.headers.get("accept")?.includes("text/event-stream") ?? false;
  const streamAbort = new AbortController();
  async function run(
    onProgress?: (received: number) => void,
    onClaim?: (claim: Answer["claims"][number]) => void,
    onReset?: () => void,
  ): Promise<Response> {
    try {
      const raw = await storage.get<unknown>("repos", id);
      if (raw === null)
        return Response.json(
          { error: { code: "NOT_FOUND", message: "Repository not found." } },
          { status: 404 },
        );
      const repository = repositorySchema.safeParse(raw);
      if (!repository.success) throw new Error("Invalid repository data");
      if (repository.data.isPrivate && input.consent !== true)
        return Response.json(
          {
            error: {
              code: "CONSENT_REQUIRED",
              message:
                "Consent is required before private repository source is sent to Gemini.",
            },
          },
          { status: 403 },
        );
      let conversation: Conversation | undefined;
      if (input.sessionId) {
        const rawConversation = await storage.get<unknown>(
          `repos/${id}/conversations`,
          input.sessionId,
        );
        if (rawConversation === null)
          return Response.json(
            {
              error: { code: "NOT_FOUND", message: "Conversation not found." },
            },
            { status: 404 },
          );
        const stored = conversationSchema.safeParse(rawConversation);
        if (!stored.success || stored.data.repoId !== id)
          throw new Error("Invalid conversation data");
        if (isSnapshotStale(stored.data, repository.data))
          return Response.json(
            {
              error: {
                code: "STALE_SESSION",
                message:
                  "The repository snapshot changed. Start a new conversation for the current source.",
              },
            },
            { status: 409 },
          );
        if (!regenerating && stored.data.turns.length >= 100)
          return Response.json(
            {
              error: {
                code: "CONVERSATION_FULL",
                message: "This conversation is full. Start a new one.",
              },
            },
            { status: 409 },
          );
        conversation = stored.data;
      }
      const lastTurn = conversation?.turns.at(-1);
      if (regenerating && (!lastTurn || lastTurn.turnId !== input.expectedLastTurnId || lastTurn.turnVersion !== input.expectedLastTurnVersion))
        return Response.json({ error: { code: "STALE_TURN", message: "The latest answer changed. Reload the conversation and try again." } }, { status: 409 });
      const question = regenerating ? lastTurn!.question : input.question;
      const reference = regenerating ? lastTurn!.reference : input.reference;
      const files = repository.data.files.flatMap((file) =>
        file.content === undefined || file.excluded
          ? []
          : [{ path: file.path, content: file.content }],
      );
      if (reference) {
        const source = files.find((file) => file.path === reference.path);
        if (
          !source ||
          (reference.line &&
            reference.line > source.content.split(/\r?\n/).length) ||
          (reference.endLine && reference.endLine > source.content.split(/\r?\n/).length)
        )
          return Response.json(
            {
              error: {
                code: "INVALID_REFERENCE",
                message: "The selected source reference is no longer available.",
              },
            },
            { status: 400 },
          );
      }
      const client = new GoogleGenAI({ apiKey: env.geminiKey });
      const signal = AbortSignal.any([
        request.signal,
        streamAbort.signal,
        AbortSignal.timeout(90_000),
      ]);
      const answer = await answerQuestion(
        files,
        question,
        async ({ system, prompt, schema, signal: abortSignal, context }) => {
          const options = {
            model: env.geminiModel,
            contents: prompt,
            config: {
              systemInstruction: system,
              responseMimeType: "application/json",
              responseJsonSchema: schema,
              maxOutputTokens: 4096,
              abortSignal,
            },
          };
          if (!onProgress) {
            const response = await client.models.generateContent(options);
            return response.text ?? "";
          }
          onReset?.();
          const chunks = await client.models.generateContentStream(options);
          let text = "";
          let lastParsed = 0;
          const seen = new Set<number>();
          for await (const chunk of chunks) {
            text += chunk.text ?? "";
            if (text.length > 100_000) throw new Error("AI response too large");
            onProgress(text.length);
            if ((chunk.text ?? "").includes("}") && text.length - lastParsed >= 64) {
              for (const claim of streamedClaims(text, context ?? [], seen)) onClaim?.(claim);
              lastParsed = text.length;
            }
          }
          for (const claim of streamedClaims(text, context ?? [], seen)) onClaim?.(claim);
          return text;
        },
        signal,
        (regenerating ? conversation?.turns.slice(0, -1) : conversation?.turns)?.slice(-4).map((turn) => ({
          question: turn.question,
          answer: turn.answer.claims
            .map((claim) => claim.text)
            .join(" ")
            .slice(0, 1200),
        })) ?? [],
        reference,
      );
      signal.throwIfAborted();
      if (conversation) {
        const updated = conversationSchema.parse({
          ...conversation,
          updatedAt: new Date().toISOString(),
          turns: regenerating ? [...conversation.turns.slice(0, -1), { ...lastTurn!, answer, turnVersion: input.expectedLastTurnVersion + 1 }] : [...conversation.turns, { question, answer, turnId: randomUUID(), turnVersion: 1, ...(reference ? { reference } : {}) }],
        });
        await storage.put(
          `repos/${id}/conversations`,
          conversation.id,
          updated,
        );
      }
      return Response.json({ answer });
    } catch (error) {
      const code =
        error instanceof Error && error.message === "AI_INVALID_RESPONSE"
          ? "AI_INVALID_RESPONSE"
          : "AI_ERROR";
      return Response.json(
        {
          error: {
            code,
            message:
              code === "AI_INVALID_RESPONSE"
                ? "The assistant returned an invalid response. Try again."
                : "The assistant could not answer. Check configuration and try again.",
          },
        },
        { status: 502 },
      );
    } finally {
      release?.();
    }
  }
  if (!streaming) return run();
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
          const response = await run((received) =>
            send("progress", { received }),
            (claim) => send("claim", { claim }),
            () => send("reset", {}),
          );
          const body: unknown = await response.json();
          send(response.ok ? "answer" : "error", body);
        } catch {
          send("error", {
            error: {
              code: "AI_ERROR",
              message: "The assistant could not answer. Try again.",
            },
          });
        } finally {
          if (!cancelled) controller.close();
        }
      })();
    },
    cancel() {
      cancelled = true;
      streamAbort.abort();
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
