import { browserStorageReady } from "@/lib/storage/browserMode";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/security/origin";
import { oauthConfiguration } from "@/lib/github/oauth";
import {
  exclusionReason,
  sanitizeEnvironmentExample,
} from "@/lib/indexing/exclusions";
import {
  workspaceCookie,
  scopedWorkspace,
  workspaceStore,
} from "@/lib/storage/workspaceStorage";
import { repositorySchema } from "@/schemas/repository";
import { beginWorkspaceReplacement } from "@/lib/storage/workspaceCoordination";
import { workspaceCapacityError } from "@/lib/storage/workspaceErrors";
import { artifactSchema, artifactIdentity } from "@/schemas/ai/artifact";
import { z } from "zod";

const maxBody = 20 * 1024 * 1024;
const bundleSchema = z.object({ repository: repositorySchema, artifacts: z.array(artifactSchema).max(1000) }).strict();
export async function GET() {
  if (!browserStorageReady())
    return Response.json(
      {
        error: {
          code: "NOT_READY",
          message: "Browser storage is not available yet.",
        },
      },
      { status: 503 },
    );
  const jar = await cookies();
  let workspace = jar.get(workspaceCookie)?.value;
  const fresh = !workspace || !/^[A-Za-z0-9_-]{43}$/.test(workspace);
  if (fresh) workspace = randomBytes(32).toString("base64url");
  try {
    const user = await getSession(jar.get(sessionCookie)?.value);
    const response = NextResponse.json({ owner: user?.id ?? "anonymous" });
    if (fresh)
      response.cookies.set(workspaceCookie, workspace!, {
        httpOnly: true,
        sameSite: "lax",
        secure:
          oauthConfiguration()?.secure ?? process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
    return response;
  } catch {
    return Response.json(
      {
        error: {
          code: "AUTH_UNAVAILABLE",
          message: "Could not open the account workspace.",
        },
      },
      { status: 503 },
    );
  }
}
async function readBody(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (
    !Number.isFinite(length) ||
    length < 0 ||
    length > maxBody ||
    !request.body
  )
    throw new Error("BODY_TOO_LARGE");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBody) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(joined));
}
export async function POST(request: Request) {
  if (!browserStorageReady())
    return Response.json(
      {
        error: {
          code: "NOT_READY",
          message: "Browser storage is not available yet.",
        },
      },
      { status: 503 },
    );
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
  const workspace = jar.get(workspaceCookie)?.value;
  if (!workspace || !/^[A-Za-z0-9_-]{43}$/.test(workspace))
    return Response.json(
      {
        error: {
          code: "WORKSPACE_NOT_INITIALIZED",
          message: "Open your workspace first.",
        },
      },
      { status: 401 },
    );
  let owner: string;
  try {
    owner = (await getSession(jar.get(sessionCookie)?.value))?.id ?? "anonymous";
  } catch {
    return Response.json({ error: { code: "AUTH_UNAVAILABLE", message: "Could not open the account workspace." } }, { status: 503 });
  }
  if (request.headers.get("x-lunexa-owner") !== owner)
    return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
  let raw: unknown;
  try {
    raw = await readBody(request);
  } catch {
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message:
            "The repository snapshot could not be read or exceeds the limit.",
        },
      },
      { status: 400 },
    );
  }
  const bundle = bundleSchema.safeParse(raw);
  const parsed = bundle.success ? { success: true as const, data: bundle.data.repository } : { success: false as const };
  if (
    !parsed.success ||
    !/^\d{1,20}$/.test(parsed.data.id) ||
    parsed.data.files.reduce(
      (total, file) => total + (file.content?.length ?? 0),
      0,
    ) >
      12 * 1024 * 1024 ||
    parsed.data.files.some(
      (file) =>
        exclusionReason(file.path, file.size) === "unsafe path" ||
        (file.content !== undefined &&
          (exclusionReason(file.path, file.size) !== null ||
            Buffer.byteLength(file.content, "utf8") > 512 * 1024 ||
            file.content.includes("\0"))),
    )
  )
    return Response.json(
      {
        error: {
          code: "INVALID_SNAPSHOT",
          message: "The saved repository snapshot is invalid or too large.",
        },
      },
      { status: 400 },
    );
  if (!bundle.success) throw new Error("Invalid bundle");
  const seen = new Set<string>();
  for (const artifact of bundle.data.artifacts) {
    const identity = artifactIdentity(artifact);
    const id = `${identity.collection}:${identity.id}`;
    if (identity.repoId !== parsed.data.id || seen.has(id) || Buffer.byteLength(JSON.stringify(artifact), "utf8") > 1024 * 1024)
      return Response.json({ error: { code: "INVALID_ARTIFACT", message: "The saved items are invalid or too large." } }, { status: 400 });
    seen.add(id);
  }
  const scope = scopedWorkspace(workspace, owner);
  const release = beginWorkspaceReplacement(scope, request.headers.get("x-lunexa-restore") ?? undefined);
  if (!release) return Response.json({ error: { code: "BUSY", message: "The workspace is in use. Try again shortly." } }, { status: 409 });
  try {
    await workspaceStore(scope).replaceRepository({
      ...parsed.data,
      files: parsed.data.files.map((file) =>
        file.content === undefined
          ? file
          : {
              ...file,
              content: sanitizeEnvironmentExample(file.path, file.content),
            },
      ),
    }, bundle.data.artifacts);
    return new Response(null, { status: 204 });
  } catch (error) {
    const capacity = workspaceCapacityError(error);
    if (capacity) return capacity;
    return Response.json(
      {
        error: {
          code: "WORKSPACE_UNAVAILABLE",
          message: "Could not open the repository in this workspace.",
        },
      },
      { status: 503 },
    );
  } finally { release(); }
}
