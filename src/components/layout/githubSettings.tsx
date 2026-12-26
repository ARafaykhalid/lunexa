"use client";

import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button, Input } from "@/components/ui";

const statusSchema = z.object({
  configured: z.boolean(),
  source: z.enum(["saved", "environment", "none"]),
  hint: z.string().optional(),
  scopes: z.array(z.string()),
  persistenceAvailable: z.boolean(),
  oauthConfigured: z.boolean(),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
export function GitHubSettings({ compact = false }: { compact?: boolean } = {}) {
  const [status, setStatus] = useState<z.infer<typeof statusSchema> | null>(
    null,
  );
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const result = new URL(window.location.href).searchParams.get("github");
    if (result === "connected" || result === "failed")
      queueMicrotask(() =>
        setMessage(
          result === "connected"
            ? "GitHub connected."
            : "GitHub authorization failed or was cancelled.",
        ),
      );
    const controller = new AbortController();
    void fetch("/api/github/token", { signal: controller.signal })
      .then(async (response) => {
        const parsed = statusSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setStatus(parsed.data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load GitHub settings.");
      });
    return () => controller.abort();
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/github/token", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        setMessage(
          errorSchema.safeParse(data).data?.error.message ??
            "Could not save the token.",
        );
        return;
      }
      const parsed = statusSchema.safeParse(data);
      if (!parsed.success) throw new Error();
      setStatus(parsed.data);
      setToken("");
      setMessage("GitHub token saved.");
    } catch {
      setMessage("Could not save the token. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/github/token", { method: "DELETE" });
      const parsed = statusSchema.safeParse(await response.json());
      if (!response.ok || !parsed.success) throw new Error();
      setStatus(parsed.data);
      setMessage("Saved token removed.");
    } catch {
      setMessage("Could not remove the token. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={compact ? "space-y-3" : "space-y-3 border-t border-border-subtle pt-4"}>
      {!compact && <h2 className="text-sm font-medium">GitHub access</h2>}
      {!status && !message && <p role="status" className="text-dense text-fg-muted">Checking access…</p>}
      {status?.source === "environment" && <p className="text-xs text-fg-secondary">Connected via server</p>}
      {status?.oauthConfigured && (
        <>
          <Button className="w-full rounded-full" render={<a href="/api/github/auth" />}>
            Continue with GitHub
          </Button>
          <div className="flex items-center gap-3 text-xs text-fg-muted">
            <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <form onSubmit={save} className="flex items-center gap-2">
        <label className="sr-only" htmlFor="github-token">
          GitHub personal access token
        </label>
        <Input
          id="github-token"
          className="min-w-0 flex-1"
          type="password"
          autoComplete="off"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="Personal access token"
          minLength={8}
          maxLength={4096}
          required
        />
        <Button size="sm" type="submit" loading={busy}>
          Save
        </Button>
      </form>
      {status && (
        <p className="text-xs text-fg-muted">
          {status.persistenceAvailable ? "Tokens are saved on this server." : "Token expires on server restart."}
        </p>
      )}
      {status?.source === "saved" && (
        <Button
          className="mt-3"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void remove()}
        >
          Remove token {status.hint}
        </Button>
      )}
      {message && (
        <p role="status" className="mt-3 text-dense text-fg-secondary">
          {message}
        </p>
      )}
    </section>
  );
}
