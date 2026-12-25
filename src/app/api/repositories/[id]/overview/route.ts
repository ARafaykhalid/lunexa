import { z } from "zod";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { sameOrigin } from "@/lib/security/origin";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { isSnapshotStale } from "@/lib/snapshot";
import { savedAnswerSchema } from "@/schemas/ai/conversation";
import { overviewSchema } from "@/schemas/ai/overview";
import { repositorySchema } from "@/schemas/repository";
import { POST as ask } from "../ask/route";
const idSchema = z.string().regex(/^\d{1,20}$/);
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  if (!idSchema.safeParse(id).success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  try {
    const [rawRepo, rawOverview] = await Promise.all([
      storage.get<unknown>("repos", id),
      storage.get<unknown>(`repos/${id}/artifacts`, "overview"),
    ]);
    if (rawRepo === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(rawRepo);
    if (!repo.success) throw new Error();
    if (rawOverview === null)
      return Response.json({ overview: null, stale: false });
    const overview = overviewSchema.safeParse(rawOverview);
    if (!overview.success) throw new Error();
    if (isSnapshotStale(overview.data, repo.data))
      return Response.json({ overview: null, stale: true });
    return Response.json({ overview: overview.data, stale: false });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load the overview.",
        },
      },
      { status: 500 },
    );
  }
  });
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage, scope) => {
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
  const { id } = await params;
  if (!idSchema.safeParse(id).success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "INVALID_BODY", message: "Invalid request." } },
      { status: 400 },
    );
  }
  const input = z.object({ consent: z.boolean() }).strict().safeParse(body);
  if (!input.success)
    return Response.json(
      { error: { code: "INVALID_BODY", message: "Invalid request." } },
      { status: 400 },
    );
  const release = acquireConversationLock(id, scope);
  if (!release)
    return Response.json(
      {
        error: {
          code: "BUSY",
          message: "Another repository action is in progress.",
        },
      },
      { status: 409 },
    );
  try {
    const rawRepo = await storage.get<unknown>("repos", id);
    if (rawRepo === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(rawRepo);
    if (!repo.success) throw new Error();
    const inner = new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(request.headers.has("x-lunexa-owner") ? { "X-Lunexa-Owner": request.headers.get("x-lunexa-owner")! } : {}), ...(request.headers.has("x-lunexa-restore") ? { "X-Lunexa-Restore": request.headers.get("x-lunexa-restore")! } : {}) },
      body: JSON.stringify({
        question:
          "Using README, package.json, source entry points and configuration, describe the repository purpose, main components, and how they fit together.",
        consent: input.data.consent,
      }),
      signal: request.signal,
    });
    const response = await ask(inner, { params: Promise.resolve({ id }) });
    if (!response.ok) return response;
    const result = z
      .object({ answer: savedAnswerSchema })
      .safeParse(await response.json());
    request.signal.throwIfAborted();
    if (!result.success) throw new Error();
    const overview = overviewSchema.parse({
      snapshotAt: repo.data.importedAt,
      snapshotKey: repo.data.snapshotKey,
      generatedAt: new Date().toISOString(),
      answer: result.data.answer,
    });
    await storage.put(`repos/${id}/artifacts`, "overview", overview);
    return Response.json({ overview, stale: false });
  } catch {
    return Response.json(
      {
        error: {
          code: "AI_ERROR",
          message: "Could not generate the overview.",
        },
      },
      { status: 500 },
    );
  } finally {
    release();
  }
  });
}
