import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { getSession, sessionCookie } from "@/lib/auth/session";
import type { Storage } from "./fileStorage";
import { createWorkspaceMemory, type WorkspaceMemory } from "./workspaceMemory";

export const workspaceCookie = "lunexa-workspace";
const shared = globalThis as typeof globalThis & {
  lunexaWorkspaceStores?: Map<string, { storage: WorkspaceMemory; used: number }>;
  lunexaWorkspaceContext?: AsyncLocalStorage<string>;
};
const stores = (shared.lunexaWorkspaceStores ??= new Map());
const context = (shared.lunexaWorkspaceContext ??= new AsyncLocalStorage());
const workspacePattern = /^[A-Za-z0-9_-]{43}$/;
const scopedPattern = /^(?:anonymous|\d{1,20}):[A-Za-z0-9_-]{43}$/;
export function scopedWorkspace(id: string, owner: string): string {
  const scope = `${owner}:${id}`;
  if (!scopedPattern.test(scope)) throw new Error("Invalid workspace scope");
  return scope;
}
export async function workspaceId() {
  const active = context.getStore();
  if (active) return active;
  const jar = await cookies();
  const value = jar.get(workspaceCookie)?.value;
  if (!value || !workspacePattern.test(value))
    throw new Error("WORKSPACE_NOT_INITIALIZED");
  const user = await getSession(jar.get(sessionCookie)?.value);
  return scopedWorkspace(value, user?.id ?? "anonymous");
}
export function runInWorkspace<T>(id: string, action: () => T): T {
  if (!scopedPattern.test(id)) throw new Error("Invalid workspace scope");
  return context.run(id, action);
}
export function workspaceStore(id: string): WorkspaceMemory {
  if (!scopedPattern.test(id)) throw new Error("Invalid workspace scope");
  const now = Date.now();
  for (const [key, entry] of stores)
    if (now - entry.used > 30 * 60_000) stores.delete(key);
  let entry = stores.get(id);
  if (!entry) {
    if (stores.size >= 50) throw new Error("WORKSPACE_CAPACITY");
    entry = { storage: createWorkspaceMemory(), used: now };
    stores.set(id, entry);
  }
  entry.used = now;
  return entry.storage;
}
export const transientStorage: Storage = {
  persistenceAvailable: false,
  async get<T>(collection: string, id: string) {
    return workspaceStore(await workspaceId()).get<T>(collection, id);
  },
  async put<T>(collection: string, id: string, value: T) {
    return workspaceStore(await workspaceId()).put(collection, id, value);
  },
  async delete(collection: string, id: string) {
    return workspaceStore(await workspaceId()).delete(collection, id);
  },
  async list(collection: string) {
    return workspaceStore(await workspaceId()).list(collection);
  },
};
