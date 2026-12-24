import { z } from "zod";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { sameOrigin } from "@/lib/security/origin";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import type { Storage } from "@/lib/storage/fileStorage";
import { conversationSchema } from "@/schemas/ai/conversation";
const idsSchema = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  sessionId: z.uuid(),
});
const titleSchema = z
  .object({ title: z.string().trim().min(1).max(100) })
  .strict();
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; sessionId: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const ids = idsSchema.safeParse(await params);
  if (!ids.success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid conversation ID." } },
      { status: 400 },
    );
  try {
    const raw = await storage.get<unknown>(
      `repos/${ids.data.id}/conversations`,
      ids.data.sessionId,
    );
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Conversation not found." } },
        { status: 404 },
      );
    const conversation = conversationSchema.safeParse(raw);
    if (!conversation.success || conversation.data.repoId !== ids.data.id)
      throw new Error();
    return Response.json({ conversation: conversation.data });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load the conversation.",
        },
      },
      { status: 500 },
    );
  }
  });
}
async function mutate(
  request: Request,
  params: Promise<{ id: string; sessionId: string }>,
  remove: boolean,
  storage: Storage,
  scope?: string,
) {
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
  const ids = idsSchema.safeParse(await params);
  if (!ids.success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid conversation ID." } },
      { status: 400 },
    );
  let title: string | undefined;
  if (!remove) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        {
          error: {
            code: "INVALID_BODY",
            message: "Enter a conversation title.",
          },
        },
        { status: 400 },
      );
    }
    const input = titleSchema.safeParse(body);
    if (!input.success)
      return Response.json(
        {
          error: {
            code: "INVALID_BODY",
            message: "Enter a conversation title.",
          },
        },
        { status: 400 },
      );
    title = input.data.title;
  }
  const release = acquireConversationLock(ids.data.id, scope);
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
    const collection = `repos/${ids.data.id}/conversations`;
    const raw = await storage.get<unknown>(collection, ids.data.sessionId);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Conversation not found." } },
        { status: 404 },
      );
    const parsed = conversationSchema.safeParse(raw);
    if (!parsed.success || parsed.data.repoId !== ids.data.id)
      throw new Error();
    if (remove) {
      await storage.delete(collection, ids.data.sessionId);
      return new Response(null, { status: 204 });
    }
    const conversation = {
      ...parsed.data,
      title: title!,
      updatedAt: new Date().toISOString(),
    };
    await storage.put(collection, ids.data.sessionId, conversation);
    return Response.json({ conversation });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not update the conversation.",
        },
      },
      { status: 500 },
    );
  } finally {
    release();
  }
}
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; sessionId: string }> },
) {
  return withRepositoryRead(request, (storage, scope) => mutate(request, params, false, storage, scope));
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; sessionId: string }> },
) {
  return withRepositoryRead(request, (storage, scope) => mutate(request, params, true, storage, scope));
}
