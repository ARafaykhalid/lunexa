import { browserStorageReady } from "@/lib/storage/browserMode";
import { beginWorkspaceOperation, beginWorkspaceRestore, endWorkspaceRestore, renewWorkspaceRestore } from "@/lib/storage/workspaceCoordination";
import { workspaceId } from "@/lib/storage/workspaceStorage";
import { sameOrigin } from "@/lib/security/origin";
async function handle(request: Request, mode: "acquire" | "release" | "renew" | "verify") {
  if (!browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  if (!sameOrigin(request))
    return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403 });
  try {
    const scope = await workspaceId();
    if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
    if (mode !== "acquire") {
      const token = request.headers.get("x-lunexa-restore") ?? "";
      if (mode === "verify") {
        const release = token ? beginWorkspaceOperation(scope, token) : null;
        if (!release) return Response.json({ error: { code: "BUSY", message: "Workspace lease is unavailable." } }, { status: 409 });
        release();
        return new Response(null, { status: 204 });
      }
      const ok = mode === "release" ? endWorkspaceRestore(scope, token) : renewWorkspaceRestore(scope, token);
      if (!ok) return Response.json({ error: { code: "BUSY", message: "Workspace lease is unavailable." } }, { status: 409 });
      return new Response(null, { status: 204 });
    }
    const token = beginWorkspaceRestore(scope);
    if (!token) return Response.json({ error: { code: "BUSY", message: "The workspace is in use. Try again shortly." } }, { status: 409 });
    return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not access the workspace." } }, { status: 503 });
  }
}
export function POST(request: Request) { return handle(request, "acquire"); }
export function DELETE(request: Request) { return handle(request, "release"); }
export function PATCH(request: Request) { return handle(request, "renew"); }
export function GET(request: Request) { return handle(request, "verify"); }
