import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  exchangeOAuthCode,
  oauthConfiguration,
  validOAuthState,
} from "@/lib/github/oauth";
import { saveGitHubToken } from "@/lib/github/token";
import { createSession, sessionCookie } from "@/lib/auth/session";
import { browserStorageReady } from "@/lib/storage/browserMode";
const querySchema = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().length(43),
});
export async function GET(request: Request) {
  const config = oauthConfiguration();
  if (!config)
    return Response.json(
      {
        error: {
          code: "OAUTH_NOT_CONFIGURED",
          message: "GitHub OAuth is not configured.",
        },
      },
      { status: 503 },
    );
  const stateName = config.secure
    ? "__Host-repolens-oauth-state"
    : "repolens-oauth-state";
  const verifierName = config.secure
    ? "__Host-repolens-oauth-verifier"
    : "repolens-oauth-verifier";
  const jar = await cookies();
  const expected = jar.get(stateName)?.value;
  const verifier = jar.get(verifierName)?.value;
  const signIn = jar.get("lunexa-auth-mode")?.value === "signin";
  const url = new URL(request.url);
  const input = querySchema.safeParse({
    code: url.searchParams.get("code"),
    state: url.searchParams.get("state"),
  });
  const finish = (result: "connected" | "failed", session?: string) => {
    const destination = new URL(signIn ? "/" : "/settings", config.origin);
    destination.searchParams.set(signIn ? "signin" : "github", result);
    const response = NextResponse.redirect(destination);
    for (const name of [stateName, verifierName, "lunexa-auth-mode"])
      response.cookies.set(name, "", {
        httpOnly: true,
        secure: config.secure,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
    if (session)
      response.cookies.set(sessionCookie, session, {
        httpOnly: true,
        secure: config.secure,
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
    return response;
  };
  if (
    !input.success ||
    (!signIn && (process.env.NODE_ENV === "production" || process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1")) ||
    (signIn && (process.env.LUNEXA_ACCOUNT_EXPERIMENTAL !== "1" || (process.env.NODE_ENV === "production" && !browserStorageReady()))) ||
    !validOAuthState(expected, input.data.state) ||
    !verifier ||
    !/^[A-Za-z0-9_-]{43}$/.test(verifier)
  )
    return finish("failed");
  try {
    const token = await exchangeOAuthCode(
      config,
      input.data.code,
      verifier,
      AbortSignal.timeout(15_000),
    );
    if (signIn) {
      const response = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${token.access_token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) return finish("failed");
      const identity = z
        .object({
          id: z.number().int().positive().safe(),
          login: z.string().min(1).max(39),
        })
        .safeParse(await response.json());
      if (!identity.success) return finish("failed");
      const session = await createSession({
        id: String(identity.data.id),
        login: identity.data.login,
      });
      return finish("connected", session);
    }
    const saved = await saveGitHubToken(token.access_token, token);
    return finish(saved.ok ? "connected" : "failed");
  } catch {
    return finish("failed");
  }
}
