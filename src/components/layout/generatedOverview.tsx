"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button, Checkbox } from "@/components/ui";
import { savedAnswerSchema } from "@/schemas/ai/conversation";
import { saveBrowserArtifact } from "@/lib/browser/repositoryStore";
import { overviewSchema } from "@/schemas/ai/overview";
import { BrowserRecoveryError, withBrowserMutation } from "@/lib/browser/mutationLease";
const responseSchema = z.object({
  overview: z
    .object({
      snapshotAt: z.iso.datetime(),
      generatedAt: z.iso.datetime(),
      answer: savedAnswerSchema,
    })
    .nullable(),
  stale: z.boolean(),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
export function GeneratedOverview({
  repoId,
  isPrivate,
  onOpen,
  browserOwner,
}: {
  repoId: string;
  isPrivate: boolean;
  onOpen: (path: string, line: number, endLine?: number) => void;
  browserOwner?: string;
}) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [overview, setOverview] =
    useState<z.infer<typeof responseSchema>["overview"]>(null);
  const [stale, setStale] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/ai/status", { signal: controller.signal })
      .then((response) => response.json())
      .then((data: unknown) => {
        const parsed = z.object({ configured: z.boolean() }).safeParse(data);
        setConfigured(parsed.success && parsed.data.configured);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfigured(false);
      });
    void fetch(`/api/repositories/${encodeURIComponent(repoId)}/overview`, {
      signal: controller.signal,
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
    })
      .then(async (response) => {
        const parsed = responseSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setOverview(parsed.data.overview);
        setStale(parsed.data.stale);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load the saved overview.");
      });
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [repoId, browserOwner]);
  async function generate() {
    setBusy(true);
    setMessage("");
    const controller = new AbortController();
    active.current = controller;
    try {
      await withBrowserMutation(browserOwner, repoId, controller.signal, async (leaseHeaders, leaseSignal) => {
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/overview`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...leaseHeaders },
          body: JSON.stringify({ consent }),
          signal: leaseSignal,
        },
      );
      const data: unknown = await response.json();
      if (!response.ok) {
        setMessage(
          errorSchema.safeParse(data).data?.error.message ??
            "Could not generate the overview.",
        );
        return;
      }
      const parsed = responseSchema.safeParse(data);
      if (!parsed.success) throw new Error();
      setOverview(parsed.data.overview);
      setStale(parsed.data.stale);
      if (browserOwner) {
        const saved = z.object({ overview: overviewSchema }).safeParse(data);
        if (!saved.success) throw new Error("The overview could not be saved in browser storage.");
        try { await saveBrowserArtifact(browserOwner, { kind: "overview", repoId, value: saved.data.overview }); }
        catch { throw new Error("The overview could not be saved in browser storage. Copy it before leaving this page."); }
      }
      });
    } catch (error) {
      if (!controller.signal.aborted || error instanceof BrowserRecoveryError)
        setMessage(error instanceof Error && browserOwner ? error.message : "Could not generate the overview. Try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  function stop() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
  }
  return (
    <section className="border-t border-border-subtle py-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">AI overview</h2>
          <p className="mt-1 text-dense leading-5 text-fg-secondary">
            Source-linked summary
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={configured !== true || (isPrivate && !consent)}
            loading={busy}
            onClick={() => void generate()}
          >
            {overview ? "Regenerate" : "Generate overview"}
          </Button>
          {busy && (
            <Button size="sm" onClick={stop}>
              Stop
            </Button>
          )}
        </div>
      </div>
      {configured === false && (
        <p className="mt-3 text-xs text-warning">
          Gemini is not configured.
        </p>
      )}
      {isPrivate && (
        <div className="mt-3">
          <Checkbox
            checked={consent}
            onCheckedChange={(checked) => setConsent(checked === true)}
            label="I consent to sending relevant private repository source to Gemini for this overview."
          />
        </div>
      )}
      {stale && (
        <p role="status" className="mt-3 text-xs text-warning">
          The repository snapshot changed. Generate a new overview for the
          current source.
        </p>
      )}
      {message && (
        <p role="alert" className="mt-3 text-dense text-danger">
          {message}
        </p>
      )}
      {busy && (
        <p role="status" className="mt-3 text-dense text-fg-secondary">
          Preparing the overview…
        </p>
      )}
      {overview && (
        <div className="mt-5 space-y-4">
          <p className="text-xs leading-5 text-fg-muted">
            AI-generated. References confirm files and lines existed in this
            snapshot; they do not verify the claims.
          </p>
          {overview.answer.claims.map((claim, index) => (
            <div key={index}>
              <p className="text-dense leading-6 whitespace-pre-wrap text-fg-secondary">
                {claim.text}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {claim.citations.map((citation, i) => (
                  <button
                    key={i}
                    onClick={() =>
                      onOpen(
                        citation.path,
                        citation.startLine,
                        citation.endLine,
                      )
                    }
                    className="break-all text-left font-mono text-xs text-accent-text hover:underline"
                  >
                    {citation.path}:{citation.startLine}
                    {citation.endLine !== citation.startLine &&
                      `-${citation.endLine}`}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {overview.answer.uncertainty && (
            <p className="text-dense text-fg-secondary">
              {overview.answer.uncertainty}
            </p>
          )}
          {overview.answer.discardedCitations > 0 && (
            <p className="text-xs text-warning">
              {overview.answer.discardedCitations} source references could not
              be verified and were removed.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
