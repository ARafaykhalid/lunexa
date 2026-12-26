import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { deleteSession, getSession, sessionCookie } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/security/origin";
import { oauthConfiguration } from "@/lib/github/oauth";
import { disconnectSessionGitHub } from "@/lib/github/sessionToken";
import { browserStorageReady } from "@/lib/storage/browserMode";

export async function GET(request: Request) {
  if (!browserStorageReady() && (process.env.NODE_ENV === "production" || request.headers.has("x-lunexa-owner")))
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const jar = await cookies();
  try {
    const user = await getSession(jar.get(sessionCookie)?.value);
    if (request.headers.has("x-lunexa-owner") && request.headers.get("x-lunexa-owner") !== (user?.id ?? "anonymous"))
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409, headers: { "Cache-Control": "no-store" } });
    return Response.json({
      user,
      configured: Boolean(
        oauthConfiguration() && process.env.MONGODB_URI?.trim(),
      ),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      {
        error: {
          code: "AUTH_UNAVAILABLE",
          message: "Sign-in is temporarily unavailable.",
        },
      },
      { status: 503 },
    );
  }
}
export async function DELETE(request: Request) {
  if (!browserStorageReady() && (process.env.NODE_ENV === "production" || request.headers.has("x-lunexa-owner")))
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  if (!sameOrigin(request))
    return Response.json(
      {
        error: {
          code: "INVALID_ORIGIN",
          message: "Request origin is not allowed.",
        },
      },
      { status: 403 },
    );
  const jar = await cookies();
  try {
    const token = jar.get(sessionCookie)?.value;
    if (process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1") {
      const user = await getSession(token);
      if (user && request.headers.get("x-lunexa-owner") !== user.id)
        return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
    }
    disconnectSessionGitHub(token);
    await deleteSession(token);
    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(sessionCookie, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: oauthConfiguration()?.secure ?? false,
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch {
    return Response.json(
      {
        error: {
          code: "AUTH_UNAVAILABLE",
          message: "Could not sign out. Try again.",
        },
      },
      { status: 503 },
    );
  }
}
