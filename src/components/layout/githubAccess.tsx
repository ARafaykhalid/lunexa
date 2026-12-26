"use client";

import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button, Input } from "@/components/ui";

export function GitHubAccess({ owner, compact = false }: { owner: string; compact?: boolean }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const headers = { "X-Lunexa-Owner": owner };
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/auth/github-credential", {
      headers: { "X-Lunexa-Owner": owner },
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const parsed = z
          .object({
            connected: z.boolean(),
            expiresAt: z.iso.datetime().nullable().optional(),
          })
          .safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setConnected(parsed.data.connected);
        setExpiresAt(parsed.data.expiresAt ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            "Could not check GitHub access. Reload the workspace to try again.",
          );
      });
    return () => controller.abort();
  }, [owner]);
  useEffect(() => {
    if (!connected || !expiresAt) return;
    const delay = Math.max(0, Date.parse(expiresAt) - Date.now());
    const timer = setTimeout(() => {
      setConnected(false);
      setExpiresAt(null);
      setMessage(
        "GitHub access expired. Reconnect to use private repositories.",
      );
    }, delay);
    return () => clearTimeout(timer);
  }, [connected, expiresAt]);
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const token = new FormData(form).get("token");
    form.reset();
    if (typeof token !== "string" || !token) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/github-credential", {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ token, consent: true }),
      });
      const value: unknown = await response.json();
      const parsed = z
        .object({
          connected: z.boolean(),
          expiresAt: z.iso.datetime().nullable().optional(),
        })
        .safeParse(value);
      if (!response.ok || !parsed.success)
        throw new Error(
          z
            .object({ error: z.object({ message: z.string() }) })
            .safeParse(value).data?.error.message ??
            "Could not connect GitHub access.",
        );
      setConnected(parsed.data.connected);
      setExpiresAt(parsed.data.expiresAt ?? null);
      setMessage("GitHub access connected for this session.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not connect GitHub access.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function disconnect() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/github-credential", {
        method: "DELETE",
        headers,
      });
      if (!response.ok) throw new Error();
      setConnected(false);
      setExpiresAt(null);
      setMessage("GitHub access disconnected.");
    } catch {
      setMessage("Could not disconnect GitHub access.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={compact ? "" : "mt-6 border-t border-border-subtle pt-5"}>
      {!compact && <h2 className="mb-1 text-sm font-medium">Private GitHub access</h2>}
      <p className="text-xs text-fg-secondary">
        {connected ? "Connected" : "Read-only token"} · Up to 30 minutes
      </p>
      {connected ? (
        <Button
          size="sm"
          className="mt-3"
          disabled={busy}
          onClick={() => void disconnect()}
        >
          Disconnect GitHub access
        </Button>
      ) : (
        connected === false && (
          <form onSubmit={connect} className="mt-3 flex gap-2">
            <label htmlFor="browser-github-token" className="sr-only">
              GitHub personal access token
            </label>
            <Input
              id="browser-github-token"
              name="token"
              type="password"
              autoComplete="off"
              required
              maxLength={4096}
              placeholder="Personal access token"
              className="min-w-0 flex-1"
            />
            <Button size="sm" type="submit" loading={busy}>
              Connect
            </Button>
          </form>
        )
      )}
      {message && (
        <p role="status" className="mt-2 text-dense text-fg-secondary">
          {message}
        </p>
      )}
    </section>
  );
}
