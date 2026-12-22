import "server-only";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { storage } from "@/lib/storage";
import {
  oauthConfiguration,
  refreshOAuthToken,
  type OAuthToken,
} from "./oauth";

const storedTokenSchema = z.object({
  token: z.string().min(8).max(4096),
  scopes: z.array(z.string()),
  refreshToken: z.string().min(8).max(4096).optional(),
  expiresAt: z.number().optional(),
});
const shared = globalThis as typeof globalThis & {
  repolensTokenRefresh?: Promise<string | undefined>;
  repolensTokenRevision?: number;
  repolensTokenQueue?: Promise<unknown>;
};
function mutate<T>(action: () => Promise<T>): Promise<T> {
  const next = (shared.repolensTokenQueue ?? Promise.resolve())
    .catch(() => undefined)
    .then(action);
  shared.repolensTokenQueue = next;
  return next;
}
function invalidatePendingRefresh() {
  shared.repolensTokenRevision = (shared.repolensTokenRevision ?? 0) + 1;
}
export async function deleteGitHubToken() {
  invalidatePendingRefresh();
  await mutate(() => storage.delete("auth", "github"));
}
export async function getGitHubToken(): Promise<string | undefined> {
  const stored = storedTokenSchema.safeParse(
    await storage.get<unknown>("auth", "github"),
  );
  if (!stored.success) return getEnv().githubToken;
  if (!stored.data.expiresAt || stored.data.expiresAt > Date.now() + 60_000)
    return stored.data.token;
  const config = oauthConfiguration();
  if (!stored.data.refreshToken || !config) return stored.data.token;
  const refreshToken = stored.data.refreshToken;
  const revision = shared.repolensTokenRevision ?? 0;
  shared.repolensTokenRefresh ??= (async () => {
    const refreshed = await refreshOAuthToken(
      config,
      refreshToken,
      AbortSignal.timeout(15_000),
    );
    const value = {
      token: refreshed.access_token,
      scopes: (refreshed.scope ?? "")
        .split(",")
        .map((scope) => scope.trim())
        .filter(Boolean),
      refreshToken: refreshed.refresh_token ?? refreshToken,
      ...(refreshed.expires_in
        ? { expiresAt: Date.now() + refreshed.expires_in * 1000 }
        : {}),
    };
    return mutate(async () => {
      if ((shared.repolensTokenRevision ?? 0) !== revision) return undefined;
      await storage.put("auth", "github", value);
      return value.token;
    });
  })().finally(() => {
    shared.repolensTokenRefresh = undefined;
  });
  return shared.repolensTokenRefresh;
}
export async function tokenStatus() {
  const stored = storedTokenSchema.safeParse(
    await storage.get<unknown>("auth", "github"),
  );
  if (stored.success)
    return {
      configured: true,
      source: "saved" as const,
      hint: `…${stored.data.token.slice(-4)}`,
      scopes: stored.data.scopes,
      persistenceAvailable: storage.persistenceAvailable,
      oauthConfigured: Boolean(oauthConfiguration()),
      oauthCallbackUrl: oauthConfiguration()?.redirectUri,
    };
  return {
    configured: Boolean(getEnv().githubToken),
    source: getEnv().githubToken ? ("environment" as const) : ("none" as const),
    scopes: [],
    persistenceAvailable: storage.persistenceAvailable,
    oauthConfigured: Boolean(oauthConfiguration()),
    oauthCallbackUrl: oauthConfiguration()?.redirectUri,
  };
}
export async function saveGitHubToken(token: string, oauth?: OAuthToken) {
  invalidatePendingRefresh();
  const revision = shared.repolensTokenRevision;
  let response: Response;
  try {
    response = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return {
      ok: false as const,
      message: "Could not reach GitHub to verify the token.",
    };
  }
  if (!response.ok)
    return {
      ok: false as const,
      message:
        response.status === 401
          ? "GitHub did not accept this token."
          : "GitHub could not verify this token. Try again later.",
    };
  const scopes = (response.headers.get("x-oauth-scopes") ?? "")
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
  const saved = await mutate(async () => {
    if (revision !== shared.repolensTokenRevision) return false;
    await storage.put("auth", "github", {
      token,
      scopes,
      ...(oauth?.refresh_token ? { refreshToken: oauth.refresh_token } : {}),
      ...(oauth?.expires_in
        ? { expiresAt: Date.now() + oauth.expires_in * 1000 }
        : {}),
    });
    return true;
  });
  return saved
    ? { ok: true as const }
    : {
        ok: false as const,
        message:
          "GitHub settings changed while verifying the token. Try again.",
      };
}
