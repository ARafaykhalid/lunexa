import { connection, NextResponse } from "next/server";
import { browserStorageReady } from "@/lib/storage/browserMode";
import {
  authorizationUrl,
  newOAuthAttempt,
  oauthConfiguration,
} from "@/lib/github/oauth";

export async function GET() {
  if (process.env.NODE_ENV === "production" && !browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Account sign-in is not available yet." } }, { status: 503 });
  await connection();
  if (process.env.LUNEXA_ACCOUNT_EXPERIMENTAL !== "1")
    return Response.json(
      {
        error: {
          code: "NOT_READY",
          message: "Account sign-in is not available yet.",
        },
      },
      { status: 503 },
    );
  const config = oauthConfiguration();
  if (!config || !process.env.MONGODB_URI?.trim())
    return Response.json(
      {
        error: {
          code: "AUTH_NOT_CONFIGURED",
          message: "Configure GitHub OAuth and MongoDB to enable sign-in.",
        },
      },
      { status: 503 },
    );
  const attempt = newOAuthAttempt();
  const response = NextResponse.redirect(
    authorizationUrl(config, attempt.state, attempt.challenge, "read:user"),
  );
  const options = {
    httpOnly: true,
    secure: config.secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600,
  };
  response.cookies.set(
    config.secure ? "__Host-repolens-oauth-state" : "repolens-oauth-state",
    attempt.state,
    options,
  );
  response.cookies.set(
    config.secure
      ? "__Host-repolens-oauth-verifier"
      : "repolens-oauth-verifier",
    attempt.verifier,
    options,
  );
  response.cookies.set("lunexa-auth-mode", "signin", options);
  return response;
}
