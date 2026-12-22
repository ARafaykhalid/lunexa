import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";

// Process-local only: credentials are never written to MongoDB or browser storage.
const shared = globalThis as typeof globalThis & {
  lunexaSessionCredentials?: Map<string, { token: string; userId: string; expiresAt: number; controller: AbortController; signal: AbortSignal }>;
  lunexaCredentialPending?: Map<string, symbol>;
};
const credentials = (shared.lunexaSessionCredentials ??= new Map());
const pending = (shared.lunexaCredentialPending ??= new Map());
const tokenSchema = z.string().min(8).max(4096);
const identitySchema = z.object({ id: z.number().int().positive().safe() });
const lifetime = 30 * 60_000;
const limit = 256;
function key(session: string) {
  return createHash("sha256").update(session).digest("hex");
}
function enabled() {
  if (process.env.LUNEXA_ACCOUNT_EXPERIMENTAL !== "1") throw new Error("ACCOUNT_NOT_READY");
}
function cleanup(now: number) {
  for (const [id, credential] of credentials)
    if (credential.expiresAt <= now) { credential.controller.abort(); credentials.delete(id); }
}

/** Verify that the GitHub token belongs to this session before keeping it in memory. */
export async function connectSessionGitHub(session: string | undefined, candidate: string): Promise<void> {
  enabled();
  const token = tokenSchema.parse(candidate);
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session)) throw new Error("SESSION_REQUIRED");
  const id = key(session);
  const attempt = Symbol();
  pending.set(id, attempt);
  try {
  const user = await getSession(session);
  if (!user || pending.get(id) !== attempt) throw new Error("SESSION_REQUIRED");
  const response = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("GITHUB_AUTH_FAILED");
  const identity = identitySchema.safeParse(await response.json());
  if (!identity.success || String(identity.data.id) !== user.id) throw new Error("GITHUB_ACCOUNT_MISMATCH");
  // Recheck after network I/O: sign-out or expiry must prevent a pending connect.
  const current = await getSession(session);
  if (!current || current.id !== user.id || pending.get(id) !== attempt) throw new Error("SESSION_REQUIRED");
  const now = Date.now();
  cleanup(now);
  if (!credentials.has(id) && credentials.size >= limit) throw new Error("CREDENTIAL_CAPACITY");
  credentials.get(id)?.controller.abort();
  const controller = new AbortController();
  credentials.set(id, { token, userId: user.id, expiresAt: now + lifetime, controller, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(lifetime)]) });
  } finally {
    if (pending.get(id) === attempt) pending.delete(id);
  }
}

/** No environment or server-wide credential fallback is permitted here. */
export async function sessionGitHubCredential(session: string | undefined): Promise<{ token: string; signal: AbortSignal; expiresAt: number } | undefined> {
  enabled();
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session)) return undefined;
  const id = key(session);
  cleanup(Date.now());
  const credential = credentials.get(id);
  if (!credential) return undefined;
  const user = await getSession(session);
  if (!user || user.id !== credential.userId || credential.expiresAt <= Date.now() || credential.signal.aborted || credentials.get(id) !== credential) {
    if (credentials.get(id) === credential) { credential.controller.abort(); credentials.delete(id); }
    return undefined;
  }
  return { token: credential.token, signal: credential.signal, expiresAt: credential.expiresAt };
}
export async function sessionGitHubToken(session: string | undefined): Promise<string | undefined> {
  return (await sessionGitHubCredential(session))?.token;
}
export function disconnectSessionGitHub(session: string | undefined): void {
  if (session && /^[A-Za-z0-9_-]{43}$/.test(session)) {
    const id = key(session);
    pending.delete(id);
    credentials.get(id)?.controller.abort();
    credentials.delete(id);
  }
}
