import { randomUUID } from "node:crypto";
import { z } from "zod";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { sameOrigin } from "@/lib/security/origin";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { conversationSchema } from "@/schemas/ai/conversation";
import { repositorySchema } from "@/schemas/repository";
const titleSchema = z
  .object({ title: z.string().trim().min(1).max(100) })
  .strict();
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  try {
    const ids = await storage.list(`repos/${id}/conversations`);
    const values = await Promise.all(
      ids.map((sessionId) =>
        storage.get<unknown>(`repos/${id}/conversations`, sessionId),
      ),
    );
    const conversations = values
      .flatMap((value) => {
        const parsed = conversationSchema.safeParse(value);
        return parsed.success && parsed.data.repoId === id
          ? [
              {
                id: parsed.data.id,
                title: parsed.data.title,
                updatedAt: parsed.data.updatedAt,
              },
            ]
          : [];
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return Response.json({ conversations });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load conversations.",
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
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: { code: "INVALID_BODY", message: "Enter a conversation title." },
      },
      { status: 400 },
    );
  }
  const input = titleSchema.safeParse(body);
  if (!input.success)
    return Response.json(
      {
        error: { code: "INVALID_BODY", message: "Enter a conversation title." },
      },
      { status: 400 },
    );
  const release = acquireConversationLock(id, scope);
  if (!release)
    return Response.json(
      {
        error: {
          code: "BUSY",
          message: "Another conversation action is in progress.",
        },
      },
      { status: 409 },
    );
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(raw);
    if (!repo.success) throw new Error();
    const now = new Date().toISOString();
    const conversation = conversationSchema.parse({
      id: randomUUID(),
      repoId: id,
      title: input.data.title,
      createdAt: now,
      updatedAt: now,
      snapshotAt: repo.data.importedAt,
      snapshotKey: repo.data.snapshotKey,
      turns: [],
    });
    await storage.put(
      `repos/${id}/conversations`,
      conversation.id,
      conversation,
    );
    return Response.json({ conversation }, { status: 201 });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not create the conversation.",
        },
      },
      { status: 500 },
    );
  } finally {
    release();
  }
  });
}
