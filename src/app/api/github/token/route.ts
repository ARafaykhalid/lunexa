import { z } from "zod";
import {
  deleteGitHubToken,
  saveGitHubToken,
  tokenStatus,
} from "@/lib/github/token";
import { sameOrigin } from "@/lib/security/origin";
import { legacyGitHubUnavailable } from "@/lib/github/legacyMode";

const schema = z
  .object({
    token: z
      .string()
      .trim()
      .min(8)
      .max(4096)
      .regex(/^[\x21-\x7e]+$/),
  })
  .strict();
export async function GET(request: Request) {
  const unavailable = legacyGitHubUnavailable(request);
  if (unavailable) return unavailable;
  try {
    return Response.json(await tokenStatus(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not read token settings.",
        },
      },
      { status: 500 },
    );
  }
}
export async function PUT(request: Request) {
  const unavailable = legacyGitHubUnavailable(request);
  if (unavailable) return unavailable;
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
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: { code: "INVALID_BODY", message: "Enter a valid GitHub token." },
      },
      { status: 400 },
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return Response.json(
      {
        error: { code: "INVALID_BODY", message: "Enter a valid GitHub token." },
      },
      { status: 400 },
    );
  try {
    const result = await saveGitHubToken(parsed.data.token);
    if (!result.ok)
      return Response.json(
        { error: { code: "TOKEN_INVALID", message: result.message } },
        { status: 422 },
      );
    return Response.json(await tokenStatus());
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not save token settings.",
        },
      },
      { status: 500 },
    );
  }
}
export async function DELETE(request: Request) {
  const unavailable = legacyGitHubUnavailable(request);
  if (unavailable) return unavailable;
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
  try {
    await deleteGitHubToken();
    return Response.json(await tokenStatus());
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not remove token settings.",
        },
      },
      { status: 500 },
    );
  }
}
