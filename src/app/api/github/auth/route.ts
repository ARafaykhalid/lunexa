import { connection, NextResponse } from "next/server";
import {
  authorizationUrl,
  newOAuthAttempt,
  oauthConfiguration,
} from "@/lib/github/oauth";
import { legacyGitHubUnavailable } from "@/lib/github/legacyMode";
export async function GET(request: Request) {
  const unavailable = legacyGitHubUnavailable(request);
  if (unavailable) return unavailable;
  await connection();
  const config = oauthConfiguration();
  if (!config)
    return Response.json(
      {
        error: {
          code: "OAUTH_NOT_CONFIGURED",
          message:
            "Configure GitHub OAuth and NEXT_PUBLIC_APP_URL on the server.",
        },
      },
      { status: 503 },
    );
  const attempt = newOAuthAttempt();
  const response = NextResponse.redirect(
    authorizationUrl(config, attempt.state, attempt.challenge),
  );
  const cookie = {
    httpOnly: true,
    secure: config.secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600,
  };
  response.cookies.set("lunexa-auth-mode", "", { ...cookie, maxAge: 0 });
  response.cookies.set(
    config.secure ? "__Host-repolens-oauth-state" : "repolens-oauth-state",
    attempt.state,
    cookie,
  );
  response.cookies.set(
    config.secure
      ? "__Host-repolens-oauth-verifier"
      : "repolens-oauth-verifier",
    attempt.verifier,
    cookie,
  );
  return response;
}
