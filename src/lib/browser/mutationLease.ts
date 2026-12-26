import { z } from "zod";
import { restoreBrowserRepository } from "./workspace";
export class BrowserRecoveryError extends Error {}

/** Serialize a server mutation with its durable browser commit against workspace restores. */
export async function withBrowserMutation<T>(owner: string | undefined, repoId: string, signal: AbortSignal | undefined, action: (headers: Record<string, string>, operationSignal?: AbortSignal) => Promise<T>, recover = true): Promise<T> {
  if (!owner) return action({}, signal);
  const response = await fetch("/api/workspace/lease", { method: "POST", headers: { "X-Lunexa-Owner": owner }, signal });
  const parsed = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).safeParse(await response.json());
  if (!response.ok || !parsed.success) throw new Error("The workspace is busy or the account changed. Try again.");
  const headers = { "X-Lunexa-Owner": owner, "X-Lunexa-Restore": parsed.data.token };
  const leaseAbort = new AbortController();
  const operationSignal = signal ? AbortSignal.any([signal, leaseAbort.signal]) : leaseAbort.signal;
  let renewing = false;
  const heartbeat = setInterval(() => {
    if (renewing) return;
    renewing = true;
    void fetch("/api/workspace/lease", { method: "PATCH", headers, signal: AbortSignal.timeout(5000) }).then((result) => {
      if (!result.ok) leaseAbort.abort(new Error("The workspace lease expired. Try again."));
    }).catch(() => leaseAbort.abort(new Error("Could not renew the workspace lease."))).finally(() => { renewing = false; });
  }, 60_000);
  try { const result = await action(headers, operationSignal); operationSignal.throwIfAborted(); return result; }
  catch (error) {
    if (!recover) throw error;
    try { await restoreBrowserRepository(owner, repoId, parsed.data.token); }
    catch {
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lunexa:workspace-recovery-failed", { detail: { owner } }));
      throw new BrowserRecoveryError("Browser storage may not reflect the last action and the temporary workspace could not be refreshed. Reload before continuing.");
    }
    throw error;
  }
  finally {
    clearInterval(heartbeat);
    await fetch("/api/workspace/lease", { method: "DELETE", headers, signal: AbortSignal.timeout(5000) }).catch(() => undefined);
  }
}
