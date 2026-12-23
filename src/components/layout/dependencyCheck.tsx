"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button, Checkbox } from "@/components/ui";
const resultSchema = z.object({
  dependencies: z.array(
    z.object({
      name: z.string(),
      declared: z.string(),
      manifest: z.string(),
      latest: z.string().optional(),
      status: z.enum([
        "within-range",
        "outside-range",
        "unsupported",
        "unavailable",
      ]),
    }),
  ),
  partial: z.boolean(),
});
type Report = z.infer<typeof resultSchema>;
export function DependencyCheck({
  repoId,
  onOpen,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
  onOpen: (path: string, line: number) => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  async function check() {
    setBusy(true);
    setMessage("");
    setReport(null);
    const controller = new AbortController();
    active.current = controller;
    try {
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/dependencies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(browserOwner ? { "X-Lunexa-Owner": browserOwner } : {}) },
          body: JSON.stringify({ confirm: true }),
          signal: controller.signal,
        },
      );
      const result = resultSchema.safeParse(await response.json());
      if (!response.ok || !result.success) throw new Error();
      setReport(result.data);
    } catch {
      if (!controller.signal.aborted)
        setMessage("Could not check npm versions. Try again later.");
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
    setMessage("Check stopped.");
  }
  const visible =
    report?.dependencies.filter(
      (item) => showAll || item.status !== "within-range",
    ) ?? [];
  const labels = {
    "within-range": "Latest is within declared range",
    "outside-range": "Latest is outside declared range",
    unsupported: "Range cannot be compared",
    unavailable: "Latest version unavailable",
  };
  return (
    <section className="mt-8 border-t border-border-subtle pt-7">
      <h2 className="text-base font-semibold">Dependency versions</h2>
      <p className="mt-2 max-w-2xl text-dense leading-5 text-fg-secondary">
        This optional check sends up to 100 package names from imported
        manifests to the public npm registry, including private package names.
        It compares the latest release with declared ranges; it does not inspect
        installed versions. Results may be cached for up to one hour.
      </p>
      <div className="mt-4 flex gap-2">
        <Button onClick={() => void check()} loading={busy}>
          Check npm versions
        </Button>
        {busy && <Button onClick={stop}>Stop</Button>}
      </div>
      {message && (
        <p role="status" className="mt-3 text-dense text-fg-secondary">
          {message}
        </p>
      )}
      {busy && (
        <p role="status" className="mt-3 text-dense text-fg-secondary">
          Checking the registry…
        </p>
      )}
      {report && (
        <>
          <div className="mt-4">
            <Checkbox
              checked={showAll}
              onCheckedChange={(checked) => setShowAll(checked === true)}
              label="Show dependencies whose latest release is within range"
            />
          </div>
          {report.partial && (
            <p className="mt-3 text-xs text-warning">
              The check was limited to 100 package names and 500 manifest
              entries.
            </p>
          )}
          {visible.length === 0 ? (
            <p className="mt-4 text-dense text-fg-secondary">
              No results to show.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
              {visible.map((item, index) => (
                <li
                  key={`${item.manifest}:${item.name}:${index}`}
                  className="py-3"
                >
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <span className="break-all font-mono text-dense text-fg">
                      {item.name}
                    </span>
                    <span className="text-xs text-fg-secondary">
                      {labels[item.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-fg-muted">
                    Declared: {item.declared}
                    {item.latest && ` · Latest: ${item.latest}`}
                  </p>
                  <button
                    onClick={() => onOpen(item.manifest, 1)}
                    className="mt-1 break-all text-left font-mono text-xs text-accent-text hover:underline"
                  >
                    {item.manifest}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
