import { z } from "zod";
import { storage } from "@/lib/storage";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { sameOrigin } from "@/lib/security/origin";
import { deriveFacts } from "@/lib/analysis/facts";
import { highlightSource } from "@/lib/source/highlight";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { beginRepositoryRemoval } from "@/lib/indexing/jobs";
import { repositorySchema } from "@/schemas/repository";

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
  const url = new URL(request.url);
  const requestedPath = url.searchParams.get("path");
  if (
    requestedPath !== null &&
    (requestedPath.length === 0 || requestedPath.length > 4096)
  )
    return Response.json(
      { error: { code: "INVALID_PATH", message: "Invalid file path." } },
      { status: 400 },
    );
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const parsed = repositorySchema.safeParse(raw);
    if (!parsed.success)
      return Response.json(
        {
          error: {
            code: "STORAGE_ERROR",
            message: "Saved repository data is invalid.",
          },
        },
        { status: 500 },
      );
    const { files, ...repository } = parsed.data;
    if (requestedPath !== null) {
      const file = files.find((entry) => entry.path === requestedPath);
      if (!file)
        return Response.json(
          { error: { code: "NOT_FOUND", message: "File not found." } },
          { status: 404 },
        );
      const tokens =
        file.content === undefined
          ? null
          : await highlightSource(file.path, file.content);
      return Response.json({
        file: { ...file, ...(tokens ? { tokens } : {}) },
      });
    }
    return Response.json({
      repository,
      facts: deriveFacts(files),
      files: files.map(({ path, size, excluded }) => ({
        path,
        size,
        excluded,
      })),
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load the repository.",
        },
      },
      { status: 500 },
    );
  }
  });
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (process.env.NODE_ENV === "production" || process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1" || request.headers.has("x-lunexa-owner"))
    return Response.json({ error: { code: "NOT_READY", message: "Remove the repository from browser storage." } }, { status: 503 });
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
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null) return new Response(null, { status: 204 });
    const repo = repositorySchema.safeParse(raw);
    if (!repo.success) throw new Error();
    const releaseConversations = acquireConversationLock(id);
    if (!releaseConversations)
      return Response.json(
        {
          error: {
            code: "BUSY",
            message:
              "Finish the conversation action before removing this repository.",
          },
        },
        { status: 409 },
      );
    try {
      const release = beginRepositoryRemoval(repo.data.fullName);
      if (!release)
        return Response.json(
          {
            error: {
              code: "BUSY",
              message:
                "Cancel or finish the import before removing this repository.",
            },
          },
          { status: 409 },
        );
      try {
        for (const collection of [
          `repos/${id}/conversations`,
          `repos/${id}/artifacts`,
          `repos/${id}/documents`,
        ]) {
          for (const itemId of await storage.list(collection))
            await storage.delete(collection, itemId);
        }
        await storage.delete("repos", id);
      } finally {
        release();
      }
    } finally {
      releaseConversations();
    }
    return new Response(null, { status: 204 });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not remove the repository.",
        },
      },
      { status: 500 },
    );
  }
}
