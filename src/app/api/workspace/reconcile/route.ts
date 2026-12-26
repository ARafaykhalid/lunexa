import { browserStorageReady } from "@/lib/storage/browserMode";
import { z } from "zod";
import { sameOrigin } from "@/lib/security/origin";
import { workspaceId, workspaceStore } from "@/lib/storage/workspaceStorage";
import { beginWorkspaceReplacement } from "@/lib/storage/workspaceCoordination";

const bodySchema = z.object({ repositories: z.array(z.string().regex(/^\d{1,20}$/)).max(1000) }).strict();
async function readBody(request: Request): Promise<unknown> {
  const max = 32 * 1024;
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length < 0 || length > max || !request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { await reader.cancel(); throw new Error(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function POST(request: Request) {
  if (!browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  if (!sameOrigin(request))
    return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403 });
  let scope: string;
  try { scope = await workspaceId(); } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not access the workspace." } }, { status: 503 });
  }
  if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
    return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
  let value: unknown;
  try { value = await readBody(request); } catch {
    return Response.json({ error: { code: "INVALID_BODY", message: "Could not read the repository list." } }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(value);
  if (!parsed.success || new Set(parsed.data.repositories).size !== parsed.data.repositories.length)
    return Response.json({ error: { code: "INVALID_BODY", message: "The repository list is invalid." } }, { status: 400 });
  const release = beginWorkspaceReplacement(scope, request.headers.get("x-lunexa-restore") ?? undefined);
  if (!release) return Response.json({ error: { code: "BUSY", message: "The workspace is in use. Try again shortly." } }, { status: 409 });
  try {
    await workspaceStore(scope).retainRepositories(parsed.data.repositories);
    return new Response(null, { status: 204 });
  } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not update the workspace." } }, { status: 503 });
  } finally { release(); }
}
