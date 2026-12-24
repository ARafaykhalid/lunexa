import "server-only";
const shared = globalThis as typeof globalThis & {
  repolensConversationLocks?: Set<string>;
};
const locks = (shared.repolensConversationLocks ??= new Set<string>());
/** Serializes conversation writes and repository removal within this process. */
export function acquireConversationLock(repoId: string, scope?: string): (() => void) | null {
  const key = scope === undefined ? repoId : `${scope}:${repoId}`;
  if (locks.has(key)) return null;
  locks.add(key);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks.delete(key);
  };
}
