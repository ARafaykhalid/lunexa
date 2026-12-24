import { z } from "zod";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { sameOrigin } from "@/lib/security/origin";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { isSnapshotStale } from "@/lib/snapshot";
import { documentSchema } from "@/schemas/ai/document";
import { repositorySchema } from "@/schemas/repository";
const idsSchema = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  documentId: z.uuid(),
});
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; documentId: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const ids = idsSchema.safeParse(await params);
  if (!ids.success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid document ID." } },
      { status: 400 },
    );
  try {
    const [rawRepo, rawDocument] = await Promise.all([
      storage.get<unknown>("repos", ids.data.id),
      storage.get<unknown>(
        `repos/${ids.data.id}/documents`,
        ids.data.documentId,
      ),
    ]);
    if (rawRepo === null || rawDocument === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Document not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(rawRepo);
    const document = documentSchema.safeParse(rawDocument);
    if (
      !repo.success ||
      !document.success ||
      document.data.repoId !== ids.data.id
    )
      throw new Error();
    return Response.json({
      document: document.data,
      stale: isSnapshotStale(document.data, repo.data),
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load the document.",
        },
      },
      { status: 500 },
    );
  }
  });
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; documentId: string }> },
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
  const ids = idsSchema.safeParse(await params);
  if (!ids.success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid document ID." } },
      { status: 400 },
    );
  const release = acquireConversationLock(ids.data.id, scope);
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
    await storage.delete(`repos/${ids.data.id}/documents`, ids.data.documentId);
    return new Response(null, { status: 204 });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not delete the document.",
        },
      },
      { status: 500 },
    );
  } finally {
    release();
  }
  });
}
