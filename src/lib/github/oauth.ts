import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getEnv } from "@/lib/env";

const oauthResponse = z.object({
  access_token: z.string().min(8),
  token_type: z.string(),
  scope: z.string().optional(),
  expires_in: z.number().positive().optional(),
  refresh_token: z.string().min(8).optional(),
  refresh_token_expires_in: z.number().positive().optional(),
});
export type OAuthToken = z.infer<typeof oauthResponse>;
export function oauthConfiguration() {
  const env = getEnv();
  if (!env.githubOAuth) return null;
  try {
    const base = new URL(env.appUrl);
    if (
      base.username ||
      base.password ||
      base.search ||
      base.hash ||
      base.pathname !== "/"
    )
      return null;
    if (
      base.protocol !== "https:" &&
      !(
        base.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
      )
    )
      return null;
    return {
      ...env.githubOAuth,
      redirectUri: new URL("/api/github/auth/callback", base).toString(),
      origin: base.origin,
      secure: base.protocol === "https:",
    };
  } catch {
    return null;
  }
}
export function newOAuthAttempt() {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { state, verifier, challenge };
}
export function validOAuthState(
  expected: string | undefined,
  actual: string | null,
): boolean {
  if (
    !expected ||
    !actual ||
    !/^[A-Za-z0-9_-]{43}$/.test(expected) ||
    !/^[A-Za-z0-9_-]{43}$/.test(actual)
  )
    return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}
export function authorizationUrl(
  config: NonNullable<ReturnType<typeof oauthConfiguration>>,
  state: string,
  challenge: string,
  scope = "repo read:user",
): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}
async function tokenRequest(
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<OAuthToken> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
    redirect: "manual",
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("OAuth token exchange failed");
  const result = oauthResponse.safeParse(await response.json());
  if (!result.success || result.data.token_type.toLowerCase() !== "bearer")
    throw new Error("OAuth token response invalid");
  return result.data;
}
export function exchangeOAuthCode(
  config: NonNullable<ReturnType<typeof oauthConfiguration>>,
  code: string,
  verifier: string,
  signal?: AbortSignal,
) {
  return tokenRequest(
    new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      code_verifier: verifier,
    }),
    signal,
  );
}
export function refreshOAuthToken(
  config: NonNullable<ReturnType<typeof oauthConfiguration>>,
  refreshToken: string,
  signal?: AbortSignal,
) {
  return tokenRequest(
    new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    signal,
  );
}
