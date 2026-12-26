"use client";

import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { Button } from "@/components/ui";

const eventKey = "lunexa-account-changed";
const sessionSchema = z.object({ user: z.object({ id: z.string().regex(/^\d{1,20}$/) }).nullable() });
export function announceAccountChange() {
  try { const channel = new BroadcastChannel(eventKey); channel.postMessage("changed"); channel.close(); } catch { /* BroadcastChannel is optional. */ }
  try { localStorage.setItem(eventKey, crypto.randomUUID()); } catch { /* Storage may be unavailable. */ }
}

/** Hide sensitive views while a tab is hidden or its account is being rechecked. */
export function AccountBoundary({ owner, children, fallback = null }: { owner: string; children: ReactNode; fallback?: ReactNode }) {
  const [verifiedOwner, setVerifiedOwner] = useState("");
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let closed = false;
    let generation = 0;
    let active: AbortController | undefined;
    let channel: BroadcastChannel | undefined;
    function lock() { generation++; active?.abort(); setChecking(true); }
    function focus() { if (!active || active.signal.aborted) verify(); }
    function verify() {
      lock();
      if (document.visibilityState === "hidden") return;
      const current = generation;
      const controller = new AbortController();
      active = controller;
      void fetch("/api/auth/session", { cache: "no-store", headers: { "X-Lunexa-Owner": owner }, signal: controller.signal }).then(async (response) => {
        const parsed = sessionSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success || (parsed.data.user?.id ?? "anonymous") !== owner) throw new Error("The account changed. Reload the workspace.");
        if (!closed && current === generation) { setError(""); setVerifiedOwner(owner); setChecking(false); }
      }).catch((reason: unknown) => {
        if (!closed && !controller.signal.aborted && current === generation) setError(reason instanceof Error ? reason.message : "Could not verify your account.");
      }).finally(() => { if (active === controller) active = undefined; });
    }
    function visibility() { if (document.visibilityState === "hidden") lock(); else verify(); }
    function storage(event: StorageEvent) { if (event.key === eventKey) verify(); }
    try { channel = new BroadcastChannel(eventKey); channel.onmessage = () => verify(); } catch { /* Storage events provide a fallback. */ }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", focus);
    window.addEventListener("storage", storage);
    verify();
    return () => { closed = true; generation++; active?.abort(); channel?.close(); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("focus", focus); window.removeEventListener("storage", storage); };
  }, [owner]);
  if (error) return (
    <main className="min-h-dvh bg-bg p-6 text-dense text-fg-secondary">
      <p role="alert">{error}</p>
      <Button onClick={() => window.location.reload()}>Reload workspace</Button>
    </main>
  );
  if (verifiedOwner !== owner) return fallback;
  // Preserve scroll, drafts and running imports while the same account is checked.
  return (
    <>
      <div className="contents" inert={checking}>
        {children}
      </div>
      {checking && (
        <div data-account-check="" inert className="fixed inset-0 h-dvh overflow-hidden bg-bg">
          {fallback}
        </div>
      )}
    </>
  );
}
