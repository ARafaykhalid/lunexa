import { browserStorageReady } from "@/lib/storage/browserMode";
import { z } from "zod";
import { getWorkspaceJob } from "@/lib/indexing/workspaceJobs";
import { workspaceId, workspaceStore } from "@/lib/storage/workspaceStorage";
import { repositorySchema } from "@/schemas/repository";
import { beginWorkspaceOperation } from "@/lib/storage/workspaceCoordination";

export async function GET(request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  if (!browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  const { jobId } = await params;
  if (!z.uuid().safeParse(jobId).success)
    return Response.json({ error: { code: "NOT_FOUND", message: "Import job not found." } }, { status: 404 });
  try {
    const scope = await workspaceId();
    if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
    const job = getWorkspaceJob(scope, jobId);
    if (!job || job.status !== "completed" || !job.repositoryId)
      return Response.json({ error: { code: "NOT_FOUND", message: "Completed import not found." } }, { status: 404 });
    const token = request.headers.get("x-lunexa-restore");
    const release = token ? beginWorkspaceOperation(scope, token) : null;
    if (!release)
      return Response.json({ error: { code: "BUSY", message: "Acquire a workspace lease before saving this import." } }, { status: 409 });
    try {
    const value = await workspaceStore(scope).get<unknown>("imports", jobId);
    const parsed = repositorySchema.safeParse(value);
    if (!parsed.success || parsed.data.id !== job.repositoryId)
      return Response.json({ error: { code: "NOT_FOUND", message: "The imported snapshot is no longer available." } }, { status: 404 });
    return Response.json({ repository: parsed.data }, { headers: { "Cache-Control": "no-store" } });
    } finally { release(); }
  } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not read the imported snapshot." } }, { status: 503 });
  }
}
