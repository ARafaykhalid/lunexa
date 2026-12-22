import "server-only";
import { randomBytes } from "node:crypto";

type Entry = { active: number; exclusive?: boolean; token?: string; expires?: number };
const shared = globalThis as typeof globalThis & { lunexaWorkspaceCoordination?: Map<string, Entry> };
const entries = (shared.lunexaWorkspaceCoordination ??= new Map<string, Entry>());
const scopePattern = /^(?:anonymous|\d{1,20}):[A-Za-z0-9_-]{43}$/;
const lifetime = 5 * 60_000;
function checked(scope: string) {
  if (!scopePattern.test(scope)) throw new Error("Invalid workspace scope");
  for (const [key, value] of entries) {
    if (!value.active && (!value.token || (value.expires ?? 0) <= Date.now())) entries.delete(key);
  }
  let entry = entries.get(scope);
  if (!entry) { entry = { active: 0 }; entries.set(scope, entry); }
  if (entry.token && (entry.expires ?? 0) <= Date.now() && entry.active === 0) {
    delete entry.token;
    delete entry.expires;
  }
  return entry;
}
function cleanup(scope: string, entry: Entry) {
  if (!entry.active && !entry.token && entries.get(scope) === entry) entries.delete(scope);
}

/** Exclusive restore lease. Every migrated workspace operation must participate. */
export function beginWorkspaceRestore(scope: string): string | null {
  const entry = checked(scope);
  if (entry.token || entry.active) return null;
  entry.token = randomBytes(32).toString("base64url");
  entry.expires = Date.now() + lifetime;
  return entry.token;
}

/** Hold through the final storage read or write; null means another operation owns the restore. */
export function beginWorkspaceOperation(scope: string, token?: string): (() => void) | null {
  const entry = checked(scope);
  if (entry.exclusive) return null;
  if (entry.token !== undefined && (entry.token !== token || (entry.expires ?? 0) <= Date.now())) return null;
  if (token !== undefined && entry.token !== token) { cleanup(scope, entry); return null; }
  entry.active++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.active--;
    if (entry.token && (entry.expires ?? 0) <= Date.now() && entry.active === 0) {
      delete entry.token;
      delete entry.expires;
    }
    cleanup(scope, entry);
  };
}

/** A replacement cannot overlap even a same-token operation still finishing after cancellation. */
export function beginWorkspaceReplacement(scope: string, token?: string): (() => void) | null {
  const entry = checked(scope);
  if (entry.active || entry.exclusive || (entry.token !== undefined && (entry.token !== token || (entry.expires ?? 0) <= Date.now())) || (token !== undefined && entry.token !== token)) {
    cleanup(scope, entry);
    return null;
  }
  entry.exclusive = true;
  entry.active++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.exclusive = false;
    entry.active--;
    if (entry.token && (entry.expires ?? 0) <= Date.now()) { delete entry.token; delete entry.expires; }
    cleanup(scope, entry);
  };
}

export function endWorkspaceRestore(scope: string, token: string): boolean {
  const entry = checked(scope);
  if (entry.token !== token || entry.active) { cleanup(scope, entry); return false; }
  delete entry.token;
  delete entry.expires;
  cleanup(scope, entry);
  return true;
}

/** Renewal can extend an active operation but cannot revive an already expired idle lease. */
export function renewWorkspaceRestore(scope: string, token: string): boolean {
  const entry = checked(scope);
  if (entry.token !== token) { cleanup(scope, entry); return false; }
  entry.expires = Date.now() + lifetime;
  return true;
}
