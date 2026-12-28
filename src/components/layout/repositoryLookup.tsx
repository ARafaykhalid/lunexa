"use client";

import { RepositoryRows } from "./workspaceLoading";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Stack, TechnologyIcon } from "./stack";
import { ArrowUpRight, FolderGit2, Trash2 } from "lucide-react";
import { z } from "zod";
import { Button, Checkbox, IconButton, Input } from "@/components/ui";
import { repositorySummary } from "@/schemas/repository";
import {
  deleteBrowserRepository,
  listBrowserRepositories,
} from "@/lib/browser/repositoryStore";
import { runBrowserImport, cancelBrowserImport } from "@/lib/browser/import";
import { restoreBrowserWorkspace } from "@/lib/browser/workspace";
import { withBrowserMutation } from "@/lib/browser/mutationLease";

const listSchema = z.object({
  repositories: z.array(repositorySummary),
  persistenceAvailable: z.boolean(),
});
const jobSchema = z.object({
  job: z.object({
    id: z.uuid(),
    repositoryId: z.string().regex(/^\d+$/).optional(),
    status: z.enum(["running", "completed", "failed", "cancelled"]),
    stage: z.enum(["metadata", "archive", "saving"]),
    bytes: z.number(),
    files: z.number(),
    totalBytes: z.number().optional(),
    error: z.object({ message: z.string() }).optional(),
  }),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });

export function RepositoryLookup({
  diagramFirst = false,
  browserOwner,
  initialRepository = "",
  onRecentChanged,
}: {
  diagramFirst?: boolean;
  browserOwner?: string;
  initialRepository?: string;
  onRecentChanged?: () => void;
} = {}) {
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    if (!diagramFirst) return;
    const controller = new AbortController();
    void fetch("/api/ai/status", { signal: controller.signal })
      .then(async (response) => {
        const status = z
          .object({ configured: z.boolean() })
          .parse(await response.json());
        if (!controller.signal.aborted) setAiAvailable(status.configured);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAiAvailable(false);
      });
    return () => controller.abort();
  }, [diagramFirst]);
  const [target, setTarget] = useState<string>();
  const [value, setValue] = useState(initialRepository);
  const [privateAccess, setPrivateAccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [job, setJob] = useState<z.infer<typeof jobSchema>["job"] | null>(null);
  const polling = useRef<AbortController | null>(null);
  const [error, setError] = useState("");
  const [browserBlocked, setBrowserBlocked] = useState(false);
  const [persistenceAvailable, setPersistenceAvailable] = useState(true);
  const [repositories, setRepositories] = useState<
    z.infer<typeof repositorySummary>[]
  >([]);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      try {
        if (browserOwner) {
          const values = await listBrowserRepositories(browserOwner);
          setRepositories(
            values.map(({ files, ...repo }) => ({
              ...repo,
              fileCount: files.length,
              readableCount: files.filter((file) => file.content !== undefined)
                .length,
            })),
          );
          setPersistenceAvailable(true);
          return;
        }
        const response = await fetch("/api/repositories", { signal });
        const data: unknown = await response.json();
        const parsed = listSchema.safeParse(data);
        if (!response.ok || !parsed.success)
          throw new Error("Could not load saved repositories.");
        setRepositories(parsed.data.repositories);
        setPersistenceAvailable(parsed.data.persistenceAvailable);
      } catch {
        if (!signal?.aborted)
          setError(
            "Could not load saved repositories. Refresh the page to try again.",
          );
      } finally {
        if (!signal?.aborted) setFetching(false);
      }
    },
    [browserOwner],
  );
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => refresh(controller.signal));
    return () => {
      controller.abort();
      polling.current?.abort();
    };
  }, [refresh]);
  async function onImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    setJob(null);
    const controller = new AbortController();
    setTarget(undefined);
    polling.current = controller;
    try {
      if (browserOwner) {
        const result = await runBrowserImport({
          owner: browserOwner,
          repository: value,
          privateAccess,
          signal: controller.signal,
          onProgress: setJob,
        });
        if (result.status === "completed") {
          try {
            await restoreBrowserWorkspace(controller.signal, browserOwner);
          } catch {
            if (!controller.signal.aborted) setBrowserBlocked(true);
            throw new Error(
              "The repository was saved in browser storage, but the temporary workspace could not be refreshed. Reload before continuing.",
            );
          }
          if (browserOwner !== "anonymous") {
            try {
              const saved = await fetch("/api/recent", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-Lunexa-Owner": browserOwner,
                },
                body: JSON.stringify({ repository: value }),
                signal: controller.signal,
              });
              if (!saved.ok) throw new Error();
              onRecentChanged?.();
            } catch {
              setError(
                "The repository was imported, but its recent link could not be saved.",
              );
            }
          }
          await refresh();
          setTarget(result.repositoryId);
          setValue("");
        }
        return;
      }
      const response = await fetch("/api/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository: value }),
        signal: controller.signal,
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        setError(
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
      if (parsed.data.job.status === "failed")
        setError(parsed.data.job.error?.message ?? "Import failed. Try again.");
      if (parsed.data.job.status === "completed") {
        await refresh();
        setTarget(parsed.data.job.repositoryId);
        setValue("");
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          browserOwner && error instanceof Error
            ? error.message
            : "Could not follow the import. The server may have restarted; refresh to check your repositories.",
        );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        polling.current = null;
      }
    }
  }
  async function cancelImport() {
    if (!job) return;
    try {
      if (browserOwner) {
        await cancelBrowserImport(browserOwner, job.id);
        return;
      }
      const response = await fetch(
        `/api/indexing/${encodeURIComponent(job.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const data: unknown = await response.json();
        setError(
          errorSchema.safeParse(data).data?.error.message ??
            "Could not cancel the import.",
        );
      }
    } catch {
      setError("Could not cancel the import. Try again.");
    }
  }
  async function remove(id: string, name: string) {
    if (!window.confirm(`Remove ${name} from this workspace?`)) return;
    setError("");
    try {
      if (browserOwner) {
        let deleted = false;
        try {
          await withBrowserMutation(
            browserOwner,
            id,
            undefined,
            async (headers, signal) => {
              const lease = await fetch("/api/workspace/lease", {
                headers,
                cache: "no-store",
                signal,
              });
              if (!lease.ok)
                throw new Error("The workspace lease expired. Try again.");
              await deleteBrowserRepository(browserOwner, id);
              deleted = true;
              const remaining = await listBrowserRepositories(browserOwner);
              const response = await fetch("/api/workspace/reconcile", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...headers },
                body: JSON.stringify({
                  repositories: remaining.map((item) => item.id),
                }),
                signal,
              });
              if (!response.ok)
                throw new Error("Could not refresh the temporary workspace.");
            },
            false,
          );
        } catch (error) {
          if (deleted) {
            setBrowserBlocked(true);
            throw new Error(
              "The repository was removed from browser storage, but the temporary workspace could not be refreshed. Reload before continuing.",
            );
          }
          throw error;
        }
        await refresh();
        return;
      }
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const data: unknown = await response.json();
        setError(
          errorSchema.safeParse(data).data?.error.message ??
            "Could not remove this repository.",
        );
        return;
      }
      await refresh();
    } catch (error) {
      setError(
        browserOwner && error instanceof Error
          ? error.message
          : "Could not remove this repository. Try again.",
      );
    }
  }
  if (browserBlocked)
    return (
      <div role="alert" className="mt-6 text-dense text-danger">
        <p>{error}</p>
        <Button onClick={() => window.location.reload()}>
          Reload workspace
        </Button>
      </div>
    );
  const current = repositories.find((repo) => repo.id === target);
  return (
    <>
      <div className={diagramFirst ? "import-block" : "mt-7"}>
        <form onSubmit={onImport} className="import-bar">
          <label htmlFor="repository-url" className="sr-only">
            GitHub repository URL or owner/repository
          </label>
          <Input
            id="repository-url"
            className="h-11 min-w-0 border-transparent bg-transparent px-3 text-base hover:border-transparent sm:text-sm"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="GitHub URL or owner/repo"
            required
            maxLength={2048}
            aria-describedby={error ? "repository-error" : undefined}
          />
          <Button
            type="submit"
            variant="primary"
            className="group h-11 rounded-full pl-5 pr-1.5 text-sm"
            loading={loading}
          >
            {diagramFirst
              ? aiAvailable === false
                ? "Open overview"
                : "Generate diagram"
              : "Import repository"}
            <span aria-hidden="true" className="cta-icon">
              <ArrowUpRight className="size-4" />
            </span>
          </Button>
        </form>
        <p className="mt-4 text-xs leading-5 text-fg-secondary">
          {diagramFirst &&
            (aiAvailable === false
              ? "Published maps or local analysis"
              : "Private AI analysis needs consent.")}
          {!browserOwner && " · Server storage"}
        </p>
        {browserOwner && browserOwner !== "anonymous" && (
          <div className="mt-3">
            <Checkbox
              checked={privateAccess}
              onCheckedChange={(checked) => setPrivateAccess(checked === true)}
              label="Use my connected GitHub access for this import"
            />
          </div>
        )}
        {loading && (
          <div className="mt-3 flex items-center gap-3">
            <p role="status" className="text-dense text-fg-secondary">
              {!job || job.stage === "metadata"
                ? "Fetching repository details…"
                : job.stage === "saving"
                  ? "Saving repository…"
                  : `Processing ${job.files} files · ${(job.bytes / 1024 / 1024).toFixed(1)} MB downloaded${job.totalBytes ? ` of ${(job.totalBytes / 1024 / 1024).toFixed(1)} MB` : ""}`}
            </p>
            {job && job.stage !== "saving" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void cancelImport()}
              >
                Cancel
              </Button>
            )}
          </div>
        )}
        {!loading && job?.status === "cancelled" && (
          <p role="status" className="mt-3 text-dense text-fg-secondary">
            Import cancelled.
          </p>
        )}
        {error && (
          <p
            id="repository-error"
            role="alert"
            className="mt-3 text-dense text-danger"
          >
            {error}
          </p>
        )}
        {!persistenceAvailable && (
          <p role="status" className="mt-3 text-dense text-warning">
            Persistence is unavailable in this environment. Repositories will be
            lost when the server restarts.
          </p>
        )}
      </div>
      {diagramFirst && current && !loading && !error && (
        <HomeDiagram
          key={current.id + current.importedAt}
          current={current}
          browserOwner={browserOwner}
          generate={
            aiAvailable !== false ||
            (current.branch ?? current.defaultBranch) === current.defaultBranch
          }
        />
      )}
      {fetching ? (
        <RepositoryRows />
      ) : repositories.length === 0 ? (
        diagramFirst ? (
          <section className="saved">
            <h2 className="mb-4 text-lg font-semibold tracking-tight">
              Recognized technologies
            </h2>
            <Stack
              items={[
                "TypeScript",
                "React",
                "Next.js",
                "Python",
                "Go",
                "Rust",
                "Java",
                "C++",
                "Docker",
              ].map((name) => ({ name }))}
            />
          </section>
        ) : (
          <div className="mt-6 flex min-h-48 flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-8 text-center">
            <FolderGit2 className="size-5 text-fg-muted" aria-hidden="true" />
            <h3 className="mt-4 text-sm font-medium">No repositories yet</h3>
            <p className="mt-2 max-w-sm text-dense leading-5 text-fg-secondary">
              Import a public GitHub repository above to browse its files.
            </p>
          </div>
        )
      ) : (
        <section className="saved">
          <h2 className="text-lg font-semibold tracking-tight">
            Saved repositories
          </h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {repositories.map((repo) => (
              <li
                key={repo.id}
                className="saved-row relative flex items-center gap-4 p-4"
              >
                {repo.language ? (
                  <TechnologyIcon name={repo.language} />
                ) : (
                  <FolderGit2
                    className="size-6 shrink-0 text-accent-text"
                    aria-hidden
                  />
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/r/${repo.id}`}
                    className="break-all text-sm font-medium text-fg after:absolute after:inset-0 hover:text-accent-text"
                  >
                    {repo.fullName}
                  </Link>

                  <p className="mt-1 font-mono text-xs text-fg-secondary">
                    {repo.language ?? repo.branch ?? repo.defaultBranch} ·{" "}
                    {repo.fileCount} {repo.fileCount === 1 ? "file" : "files"}
                    {repo.partial ? " (partial)" : ""}
                  </p>
                </div>
                <IconButton
                  variant="ghost"
                  className="relative"
                  label={`Remove ${repo.fullName}`}
                  onClick={() => void remove(repo.id, repo.fullName)}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function HomeDiagram({
  current,
  browserOwner,
  generate,
}: {
  generate: boolean;
  current: z.infer<typeof repositorySummary>;
  browserOwner?: string;
}) {
  const router = useRouter();
  useEffect(() => {
    if (generate && !current.isPrivate) {
      try {
        sessionStorage.setItem(
          "lunexa:generate",
          JSON.stringify([browserOwner, current.id, current.importedAt]),
        );
      } catch {
        /* Manual generation stays available when storage is blocked. */
      }
    }
    router.push(`/r/${current.id}`);
  }, [current, browserOwner, router, generate]);
  return (
    <p role="status" className="mt-4 text-center text-sm text-fg-secondary">
      Opening overview…
    </p>
  );
}
