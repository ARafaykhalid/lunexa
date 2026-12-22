import { browserStorageReady } from "@/lib/storage/browserMode";
import { workspaceId, workspaceStore } from "@/lib/storage/workspaceStorage";
import { repositorySchema } from "@/schemas/repository";
import { beginWorkspaceOperation } from "@/lib/storage/workspaceCoordination";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!browserStorageReady())
    return Response.json(
      {
        error: {
          code: "NOT_READY",
          message: "Browser storage is not available yet.",
        },
      },
      { status: 503 },
    );
  const { id } = await params;
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  try {
    const scope = await workspaceId();
    const owner = scope.slice(0, scope.indexOf(":"));
    if (request.headers.get("x-lunexa-owner") !== owner)
      return Response.json(
        { error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } },
        { status: 409 },
      );
    const release = beginWorkspaceOperation(scope, request.headers.get("x-lunexa-restore") ?? undefined);
    if (!release) return Response.json({ error: { code: "BUSY", message: "The workspace is in use. Try again shortly." } }, { status: 409 });
    try {
    const raw = await workspaceStore(scope).get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Repository not found in this workspace.",
          },
        },
        { status: 404 },
      );
    const repository = repositorySchema.parse(raw);
    return Response.json(
      { repository },
      { headers: { "Cache-Control": "no-store" } },
    );
    } finally { release(); }
  } catch {
    return Response.json(
      {
        error: {
          code: "WORKSPACE_UNAVAILABLE",
          message: "Could not read the imported snapshot.",
        },
      },
      { status: 503 },
    );
  }
}
