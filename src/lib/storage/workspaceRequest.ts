import "server-only";
import { beginWorkspaceOperation } from "./workspaceCoordination";
import { workspaceId } from "./workspaceStorage";

/** Wrap a migrated handler; the returned lease remains held until its response stream ends. */
export async function withWorkspaceRequest(request: Request, action: (scope: string) => Promise<Response>): Promise<Response> {
  let scope: string;
  try { scope = await workspaceId(); } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not access the workspace." } }, { status: 503 });
  }
  if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
    return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
  const release = beginWorkspaceOperation(scope, request.headers.get("x-lunexa-restore") ?? undefined);
  if (!release) return Response.json({ error: { code: "BUSY", message: "The workspace is being restored. Try again shortly." } }, { status: 409 });
  let response: Response;
  try { response = await action(scope); } catch (error) { release(); throw error; }
  if (!response.body) { release(); return response; }
  const reader = response.body.getReader();
  let closed = false;
  let cancelling = false;
  const timer = setTimeout(() => abort(), 120_000);
  timer.unref?.();
  const finish = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    request.signal.removeEventListener("abort", abort);
    release();
  };
  const abort = () => { if (closed || cancelling) return; cancelling = true; void reader.cancel().catch(() => undefined).finally(finish); };
  request.signal.addEventListener("abort", abort, { once: true });
  if (request.signal.aborted) abort();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (closed) { controller.close(); return; }
      try {
        const next = await reader.read();
        if (next.done) { if (!cancelling) finish(); controller.close(); }
        else controller.enqueue(next.value);
      } catch (error) { if (!cancelling) finish(); controller.error(error); }
    },
    async cancel(reason) { cancelling = true; try { await reader.cancel(reason); } finally { finish(); } },
  });
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}
