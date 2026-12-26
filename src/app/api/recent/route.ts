import { cookies } from "next/headers";
import { z } from "zod";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { parseGitHubRepository } from "@/lib/github/parseUrl";
import { mongoDatabase } from "@/lib/mongo/client";
import { sameOrigin } from "@/lib/security/origin";
import { browserStorageReady } from "@/lib/storage/browserMode";

type Recent = {
  _id: string;
  userId: string;
  name: string;
  url: string;
  updatedAt: Date;
};
const bodySchema = z
  .object({ repository: z.string().trim().min(1).max(2048) })
  .strict();
async function readBody(request: Request): Promise<unknown> {
  const maxBytes = 8192;
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length < 0 || length > maxBytes || !request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new Error(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
const unauthorized = () =>
  Response.json(
    {
      error: {
        code: "SIGN_IN_REQUIRED",
        message: "Sign in to save recent repositories.",
      },
    },
    { status: 401 },
  );
async function user() {
  return getSession((await cookies()).get(sessionCookie)?.value);
}
function accountChanged(request: Request, id: string) {
  return process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1" && request.headers.get("x-lunexa-owner") !== id;
}
const changed = () => Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
const notReady = () => Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
function browserUnavailable(request: Request) {
  return !browserStorageReady() && (process.env.NODE_ENV === "production" || request.headers.has("x-lunexa-owner"));
}
export async function GET(request: Request) {
  if (browserUnavailable(request)) return notReady();
  try {
    const current = await user();
    if (!current) return unauthorized();
    if (accountChanged(request, current.id)) return changed();
    const db = await mongoDatabase();
    const links = await db
      .collection<Recent>("recent_repositories")
      .find(
        { userId: current.id },
        { projection: { _id: 0, name: 1, url: 1, updatedAt: 1 } },
      )
      .sort({ updatedAt: -1 })
      .limit(50)
      .toArray();
    return Response.json({ repositories: links }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      {
        error: {
          code: "DATABASE_ERROR",
          message: "Could not load recent repositories.",
        },
      },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  if (browserUnavailable(request)) return notReady();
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
  let raw: unknown;
  try {
    raw = await readBody(request);
  } catch {
    raw = null;
  }
  const input = bodySchema.safeParse(raw);
  const parsed = input.success
    ? parseGitHubRepository(input.data.repository)
    : null;
  if (!parsed)
    return Response.json(
      {
        error: {
          code: "INVALID_REPOSITORY",
          message: "Enter a valid GitHub repository link.",
        },
      },
      { status: 400 },
    );
  try {
    const current = await user();
    if (!current) return unauthorized();
    if (accountChanged(request, current.id)) return changed();
    const name = `${parsed.owner}/${parsed.repo}`;
    const db = await mongoDatabase();
    await db
      .collection<Recent>("recent_repositories")
      .updateOne(
        { _id: `${current.id}:${name.toLowerCase()}` },
        {
          $set: {
            userId: current.id,
            name,
            url: `https://github.com/${name}`,
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
    return new Response(null, { status: 204 });
  } catch {
    return Response.json(
      {
        error: {
          code: "DATABASE_ERROR",
          message: "Could not save this recent repository.",
        },
      },
      { status: 503 },
    );
  }
}
export async function DELETE(request: Request) {
  if (browserUnavailable(request)) return notReady();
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
  let raw: unknown;
  try {
    raw = await readBody(request);
  } catch {
    raw = null;
  }
  const input = bodySchema.safeParse(raw);
  const parsed = input.success
    ? parseGitHubRepository(input.data.repository)
    : null;
  if (!parsed)
    return Response.json(
      {
        error: {
          code: "INVALID_REPOSITORY",
          message: "Enter a valid GitHub repository link.",
        },
      },
      { status: 400 },
    );
  try {
    const current = await user();
    if (!current) return unauthorized();
    if (accountChanged(request, current.id)) return changed();
    const db = await mongoDatabase();
    await db
      .collection<Recent>("recent_repositories")
      .deleteOne({
        _id: `${current.id}:${parsed.owner.toLowerCase()}/${parsed.repo.toLowerCase()}`,
        userId: current.id,
      });
    return new Response(null, { status: 204 });
  } catch {
    return Response.json(
      {
        error: {
          code: "DATABASE_ERROR",
          message: "Could not remove the recent repository.",
        },
      },
      { status: 503 },
    );
  }
}
