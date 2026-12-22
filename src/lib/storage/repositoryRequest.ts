import "server-only";
import { storage } from "@/lib/storage";
import type { Storage } from "./fileStorage";
import { workspaceStore } from "./workspaceStorage";
import { withWorkspaceRequest } from "./workspaceRequest";
import { browserStorageReady } from "./browserMode";

/** The browser mode never falls back to legacy storage when the workspace is unavailable. */
export function withRepositoryRead(request: Request, action: (store: Storage, scope?: string) => Promise<Response>): Promise<Response> {
  const experimental = process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1";
  if (experimental && !browserStorageReady())
    return Promise.resolve(Response.json({ error: { code: "NOT_READY", message: "Browser storage requires a single-instance deployment." } }, { status: 503 }));
  if (!experimental && (process.env.NODE_ENV === "production" || request.headers.has("x-lunexa-owner")))
    return Promise.resolve(Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 }));
  if (!experimental) return action(storage);
  return withWorkspaceRequest(request, async (scope) => action(workspaceStore(scope), scope));
}
