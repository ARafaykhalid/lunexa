import { browserStorageReady } from "@/lib/storage/browserMode";
import { z } from "zod";
import { sameOrigin } from "@/lib/security/origin";
import { workspaceId, workspaceStore } from "@/lib/storage/workspaceStorage";
import { beginWorkspaceOperation } from "@/lib/storage/workspaceCoordination";
import { workspaceCapacityError } from "@/lib/storage/workspaceErrors";
import { artifactSchema, artifactIdentity } from "@/schemas/ai/artifact";
import { repositorySchema } from "@/schemas/repository";

const maxBytes = 1024 * 1024;
const querySchema = z.object({ kind: z.enum(["conversation", "document", "overview"]), repoId: z.string().regex(/^\d{1,20}$/), id: z.string() }).refine(({ kind, id }) => kind === "overview" ? id === "overview" : z.uuid().safeParse(id).success);
export async function GET(request: Request) {
  if (!browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  const query = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ kind: query.get("kind"), repoId: query.get("repoId"), id: query.get("id") });
  if (!parsed.success)
    return Response.json({ error: { code: "INVALID_QUERY", message: "Invalid saved item." } }, { status: 400 });
  try {
    const scope = await workspaceId();
    if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
    const release = beginWorkspaceOperation(scope, request.headers.get("x-lunexa-restore") ?? undefined);
    if (!release) return Response.json({ error: { code: "BUSY", message: "The workspace is in use. Try again shortly." } }, { status: 409 });
    try {
    const { repoId, id, kind } = parsed.data;
    const collection = kind === "conversation" ? "conversations" : kind === "document" ? "documents" : "artifacts";
    const value = await workspaceStore(scope).get<unknown>(`repos/${repoId}/${collection}`, id);
    const artifact = artifactSchema.safeParse(kind === "overview" ? { kind, value, repoId } : { kind, value });
    if (!artifact.success || artifactIdentity(artifact.data).id !== id || artifactIdentity(artifact.data).repoId !== repoId)
      return Response.json({ error: { code: "NOT_FOUND", message: "The saved item is no longer available." } }, { status: 404 });
    return Response.json({ artifact: artifact.data }, { headers: { "Cache-Control": "no-store" } });
    } finally { release(); }
  } catch {
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not read the saved item." } }, { status: 503 });
  }
}
async function readBounded(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length < 0 || length > maxBytes || !request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) { await reader.cancel(); throw new Error(); }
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
  let body: unknown;
  try { body = await readBounded(request); } catch {
    return Response.json({ error: { code: "INVALID_BODY", message: "The saved item could not be read or is too large." } }, { status: 400 });
  }
  const artifact = artifactSchema.safeParse(body);
  if (!artifact.success)
    return Response.json({ error: { code: "INVALID_ARTIFACT", message: "The saved item is invalid." } }, { status: 400 });
  const release = beginWorkspaceOperation(scope, request.headers.get("x-lunexa-restore") ?? undefined);
  if (!release) return Response.json({ error: { code: "BUSY", message: "The workspace is in use. Try again shortly." } }, { status: 409 });
  try {
    const store = workspaceStore(scope);
    const { repoId, id, collection } = artifactIdentity(artifact.data);
    const repository = repositorySchema.safeParse(await store.get("repos", repoId));
    if (!repository.success || repository.data.id !== repoId)
      return Response.json({ error: { code: "NOT_FOUND", message: "Open the repository before restoring its saved items." } }, { status: 404 });
    await store.put(`repos/${repoId}/${collection}`, id, artifact.data.value);
    return new Response(null, { status: 204 });
  } catch (error) {
    const capacity = workspaceCapacityError(error);
    if (capacity) return capacity;
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not restore the saved item." } }, { status: 503 });
  } finally { release(); }
}
