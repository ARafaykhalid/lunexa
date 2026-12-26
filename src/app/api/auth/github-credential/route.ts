import { cookies } from "next/headers";
import { browserStorageReady } from "@/lib/storage/browserMode";
import { z } from "zod";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { connectSessionGitHub, disconnectSessionGitHub, sessionGitHubCredential } from "@/lib/github/sessionToken";
import { sameOrigin } from "@/lib/security/origin";

const schema = z.object({ token: z.string().trim().min(8).max(4096).regex(/^[\x21-\x7e]+$/), consent: z.literal(true) }).strict();
async function readBody(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length < 0 || length > 8192 || !request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) { await reader.cancel(); throw new Error(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function handle(request: Request, method: "GET" | "PUT" | "DELETE") {
  const headers = { "Cache-Control": "no-store" };
  if (process.env.LUNEXA_ACCOUNT_EXPERIMENTAL !== "1" || !browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Per-account GitHub access is not available yet." } }, { status: 503, headers });
  if (method !== "GET" && !sameOrigin(request))
    return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403, headers });
  try {
    const session = (await cookies()).get(sessionCookie)?.value;
    const user = await getSession(session);
    if (!user || !session) return Response.json({ error: { code: "SIGN_IN_REQUIRED", message: "Sign in to connect GitHub access." } }, { status: 401, headers });
    if (request.headers.get("x-lunexa-owner") !== user.id)
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409, headers });
    if (method === "DELETE") { disconnectSessionGitHub(session); return new Response(null, { status: 204, headers }); }
    if (method === "PUT") {
      let body: unknown;
      try { body = await readBody(request); } catch { body = null; }
      const parsed = schema.safeParse(body);
      if (!parsed.success) return Response.json({ error: { code: "INVALID_BODY", message: "Enter a token and confirm GitHub access." } }, { status: 400, headers });
      await connectSessionGitHub(session, parsed.data.token);
    }
    const credential = await sessionGitHubCredential(session);
    return Response.json({ connected: Boolean(credential), storage: "temporary", expiresAt: credential ? new Date(credential.expiresAt).toISOString() : null }, { headers });
  } catch (error) {
    if (error instanceof Error && ["GITHUB_ACCOUNT_MISMATCH", "GITHUB_AUTH_FAILED"].includes(error.message))
      return Response.json({ error: { code: "TOKEN_INVALID", message: "GitHub could not verify a token for this signed-in account." } }, { status: 422, headers });
    return Response.json({ error: { code: "AUTH_UNAVAILABLE", message: "Could not update GitHub access. Try again." } }, { status: 503, headers });
  }
}
export function GET(request: Request) { return handle(request, "GET"); }
export function PUT(request: Request) { return handle(request, "PUT"); }
export function DELETE(request: Request) { return handle(request, "DELETE"); }
