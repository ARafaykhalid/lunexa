"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button, Select } from "@/components/ui";
import { cancelBrowserImport, runBrowserImport } from "@/lib/browser/import";
const branchesSchema = z.object({
  branches: z.array(z.string()),
  partial: z.boolean(),
});
const jobSchema = z.object({
  job: z.object({
    id: z.uuid(),
    status: z.enum(["running", "completed", "failed", "cancelled"]),
    stage: z.enum(["metadata", "archive", "saving"]),
    files: z.number(),
    error: z.object({ message: z.string() }).optional(),
  }),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
export function BranchSelector({
  repoId,
  current,
  browserOwner,
  repositoryName,
  isPrivate,
}: {
  repoId: string;
  current: string;
  browserOwner?: string;
  repositoryName?: string;
  isPrivate?: boolean;
}) {
  const [branches, setBranches] = useState<string[]>([]);
  const [partial, setPartial] = useState(false);
  const [branch, setBranch] = useState(current);
  const [job, setJob] = useState<z.infer<typeof jobSchema>["job"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [privateBranchAccess, setPrivateBranchAccess] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    if (browserOwner && isPrivate && !privateBranchAccess) return;
    const controller = new AbortController();
    void fetch(`/api/repositories/${encodeURIComponent(repoId)}/branches${browserOwner && isPrivate ? "?privateAccess=1" : ""}`, {
      signal: controller.signal,
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
    })
      .then(async (response) => {
        const parsed = branchesSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setBranches(parsed.data.branches);
        setPartial(parsed.data.partial);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load branches from GitHub.");
      });
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [repoId, browserOwner, isPrivate, privateBranchAccess]);
  async function run() {
    if (
      branch !== current &&
      !window.confirm(`Replace the current imported snapshot with ${branch}?`)
    )
      return;
    setBusy(true);
    setMessage("");
    const controller = new AbortController();
    active.current = controller;
    try {
      if (browserOwner) {
        if (!repositoryName) throw new Error("The repository name is unavailable.");
        const result = await runBrowserImport({ owner: browserOwner, repository: repositoryName, branch, privateAccess: isPrivate, signal: controller.signal, onProgress: setJob });
        if (result.status === "completed") { window.location.reload(); return; }
        setMessage("Import cancelled; the previous snapshot is unchanged.");
        return;
      }
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/reindex`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ branch }),
          signal: controller.signal,
        },
      );
      const data: unknown = await response.json();
      if (!response.ok) {
        setMessage(
          errorSchema.safeParse(data).data?.error.message ??
            "Could not start the import.",
        );
        return;
      }
      let parsed = jobSchema.safeParse(data);
      if (!parsed.success) throw new Error();
      setJob(parsed.data.job);
      while (parsed.data.job.status === "running") {
        await new Promise((resolve) => setTimeout(resolve, 700));
        const next = await fetch(
          `/api/indexing/${encodeURIComponent(parsed.data.job.id)}`,
          { signal: controller.signal },
        );
        parsed = jobSchema.safeParse(await next.json());
        if (!next.ok || !parsed.success) throw new Error();
        setJob(parsed.data.job);
      }
      if (parsed.data.job.status === "completed") {
        window.location.reload();
        return;
      }
      setMessage(
        parsed.data.job.status === "cancelled"
          ? "Import cancelled; the previous snapshot is unchanged."
          : (parsed.data.job.error?.message ?? "Import failed."),
      );
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(browserOwner && error instanceof Error ? error.message : "Could not follow the import. Refresh to check its result.");
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        active.current = null;
      }
    }
  }
  async function cancel() {
    if (!job) return;
    try {
      if (browserOwner) { await cancelBrowserImport(browserOwner, job.id); return; }
      const response = await fetch(
        `/api/indexing/${encodeURIComponent(job.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok)
        setMessage("The import is being saved and can no longer be cancelled.");
    } catch {
      setMessage("Could not cancel the import.");
    }
  }
  const options = [...new Set([current, ...branches])].map((name) => ({
    value: name,
    label: name,
  }));
  return (
    <section className="border-b border-border-subtle py-6">
      <h2 className="text-dense font-medium">Branch</h2>
      <p className="mt-1 text-xs leading-5 text-fg-secondary">
        Switching branches replaces this repository’s imported snapshot.
      </p>
      {browserOwner && isPrivate && !privateBranchAccess && <Button className="mt-3" size="sm" onClick={() => setPrivateBranchAccess(true)}>Load private branches with my GitHub access</Button>}
      <div className="mt-3 flex max-w-md gap-2">
        <Select
          aria-label="Choose branch"
          value={branch}
          onValueChange={setBranch}
          options={options}
          disabled={busy}
        />
        <Button onClick={() => void run()} loading={busy}>
          {branch === current ? "Re-import" : "Switch branch"}
        </Button>
      </div>
      {partial && (
        <p className="mt-2 text-xs text-fg-muted">
          Showing the first 100 branches.
        </p>
      )}
      {busy && job && (
        <div className="mt-3 flex items-center gap-2">
          <p role="status" className="text-xs text-fg-secondary">
            {job.stage === "saving"
              ? "Saving…"
              : `Processing ${job.files} files…`}
          </p>
          {job.stage !== "saving" && (
            <Button size="sm" variant="ghost" onClick={() => void cancel()}>
              Cancel
            </Button>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="mt-3 text-xs text-fg-secondary">
          {message}
        </p>
      )}
    </section>
  );
}
