import { z } from "zod";
import {
  listBrowserRepositories,
  getBrowserBundle,
} from "./repositoryStore";

const workspaceSchema = z.object({
  owner: z.string().regex(/^(?:anonymous|\d{1,20})$/),
});
export async function browserWorkspace(signal?: AbortSignal) {
  const response = await fetch("/api/workspace", { signal, cache: "no-store" });
  const value: unknown = await response.json();
  const parsed = workspaceSchema.safeParse(value);
  if (!response.ok || !parsed.success)
    throw new Error(
      "Could not open browser storage. Check your account and try again.",
    );
  return parsed.data;
}
/** Restore the last committed browser state while an exclusive workspace lease is held. */
export async function restoreBrowserRepository(owner: string, repoId: string, leaseToken: string): Promise<void> {
  const bundle = await getBrowserBundle(owner, repoId);
  if (!bundle) throw new Error("The saved repository is no longer available in this browser.");
  const body = JSON.stringify(bundle);
  if (new TextEncoder().encode(body).byteLength > 20 * 1024 * 1024)
    throw new Error("The saved repository and its items are too large to restore.");
  const signal = AbortSignal.timeout(90_000);
  for (;;) {
    signal.throwIfAborted();
    const response = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Lunexa-Owner": owner, "X-Lunexa-Restore": leaseToken },
      body,
      signal,
    });
    if (response.ok) return;
    const error = z.object({ error: z.object({ code: z.string() }) }).safeParse(await response.json().catch(() => null));
    if (response.status !== 409 || error.data?.error.code !== "BUSY")
      throw new Error("Could not restore the saved repository.");
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}
/** Rehydrates transient server processing from this browser's authoritative snapshots. */
export async function restoreBrowserWorkspace(signal?: AbortSignal, expectedOwner?: string) {
  const { owner } = await browserWorkspace(signal);
  if (expectedOwner !== undefined && owner !== expectedOwner)
    throw new Error("The account changed. Open the workspace again.");
  const lease = await fetch("/api/workspace/lease", { method: "POST", headers: { "X-Lunexa-Owner": owner }, signal });
  const leaseValue: unknown = await lease.json();
  const parsedLease = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).safeParse(leaseValue);
  if (!lease.ok || !parsedLease.success) throw new Error("The workspace is in use. Try again shortly.");
  const token = parsedLease.data.token;
  const lost = new AbortController();
  const activeSignal = signal ? AbortSignal.any([signal, lost.signal]) : lost.signal;
  let renewing = false;
  const heartbeat = setInterval(() => {
    if (renewing) return;
    renewing = true;
    void fetch("/api/workspace/lease", {
      method: "PATCH", headers: { "X-Lunexa-Owner": owner, "X-Lunexa-Restore": token },
      signal: AbortSignal.timeout(10_000),
    }).then((response) => { if (!response.ok) lost.abort(); }).catch(() => lost.abort()).finally(() => { renewing = false; });
  }, 60_000);
  try {
  const repositories = await listBrowserRepositories(owner);
  for (const repository of repositories) {
    const bundle = await getBrowserBundle(owner, repository.id);
    if (!bundle) throw new Error(`Could not open ${repository.fullName} from browser storage.`);
    const body = JSON.stringify(bundle);
    if (new TextEncoder().encode(body).byteLength > 20 * 1024 * 1024)
      throw new Error(`${repository.fullName} and its saved items are too large to restore. Remove saved items and try again.`);
    const response = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Lunexa-Owner": owner, "X-Lunexa-Restore": token },
      body,
      signal: activeSignal,
    });
    if (!response.ok) {
      if (response.status === 507)
        throw new Error("The temporary workspace is full. Remove a repository or saved items and try again.");
      throw new Error(
        `Could not open ${repository.fullName} from browser storage.`,
      );
    }
  }
  const reconciled = await fetch("/api/workspace/reconcile", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Lunexa-Owner": owner, "X-Lunexa-Restore": token },
    body: JSON.stringify({ repositories: repositories.map((repository) => repository.id) }), signal: activeSignal,
  });
  if (!reconciled.ok) throw new Error("Could not finish restoring the browser workspace.");
  activeSignal.throwIfAborted();
  return { owner, repositories };
  } catch (error) {
    if (lost.signal.aborted) throw new Error("The workspace lease expired. Open the workspace again.");
    throw error;
  } finally {
    clearInterval(heartbeat);
    await fetch("/api/workspace/lease", { method: "DELETE", headers: { "X-Lunexa-Owner": owner, "X-Lunexa-Restore": token }, signal: AbortSignal.timeout(5000) }).catch(() => undefined);
  }
}
