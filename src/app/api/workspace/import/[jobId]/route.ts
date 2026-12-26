import { browserStorageReady } from "@/lib/storage/browserMode";
import { z } from "zod";
import { cancelWorkspaceJob, getWorkspaceJob } from "@/lib/indexing/workspaceJobs";
import { sameOrigin } from "@/lib/security/origin";
import { workspaceId } from "@/lib/storage/workspaceStorage";

async function handle(request: Request, params: Promise<{ jobId: string }>, cancel: boolean) {
  if (!browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  if (cancel && !sameOrigin(request))
    return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403 });
  const { jobId } = await params;
  try {
    const scope = await workspaceId();
    if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
    const job = z.uuid().safeParse(jobId).success ? getWorkspaceJob(scope, jobId) : undefined;
    if (!job) return Response.json({ error: { code: "NOT_FOUND", message: "Import job not found. The server may have restarted." } }, { status: 404 });
    if (!cancel) return Response.json({ job }, { headers: { "Cache-Control": "no-store" } });
    if (cancelWorkspaceJob(scope, jobId) === "saving")
      return Response.json({ error: { code: "SAVING", message: "The import is being saved and can no longer be cancelled." } }, { status: 409 });
    return new Response(null, { status: 204 });
  } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not access the workspace." } }, { status: 503 });
  }
}
export function GET(request: Request, { params }: { params: Promise<{ jobId: string }> }) { return handle(request, params, false); }
export function DELETE(request: Request, { params }: { params: Promise<{ jobId: string }> }) { return handle(request, params, true); }
