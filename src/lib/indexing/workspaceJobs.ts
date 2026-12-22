import "server-only";
import { randomUUID } from "node:crypto";
import { GitHubError } from "@/lib/github/client";
import { importRepository } from "@/lib/github/importRepository";
import { parseGitHubRepository } from "@/lib/github/parseUrl";
import { workspaceStore } from "@/lib/storage/workspaceStorage";
import { repositorySchema } from "@/schemas/repository";
import type { JobSnapshot } from "./jobs";

type Job = { scope: string; source: string; snapshot: JobSnapshot; controller: AbortController };
const shared = globalThis as typeof globalThis & { lunexaWorkspaceJobs?: Map<string, Job> };
const jobs = (shared.lunexaWorkspaceJobs ??= new Map<string, Job>());

export function getWorkspaceJob(scope: string, id: string): JobSnapshot | undefined {
  const job = jobs.get(id);
  return job?.scope === scope ? job.snapshot : undefined;
}

export function cancelWorkspaceJob(scope: string, id: string): "cancelled" | "saving" | "not_found" {
  const job = jobs.get(id);
  if (!job || job.scope !== scope) return "not_found";
  if (job.snapshot.status !== "running") return "cancelled";
  if (job.snapshot.stage === "saving") return "saving";
  job.controller.abort();
  job.snapshot = { ...job.snapshot, status: "cancelled" };
  return "cancelled";
}

/** Credentials are supplied explicitly for this job; no shared token fallback is used. */
export function startWorkspaceImport(scope: string, input: string, branch?: string, credential?: { token: string; signal: AbortSignal; authorize: () => Promise<boolean> }): JobSnapshot {
  const repository = parseGitHubRepository(input);
  if (!repository) throw new GitHubError("INVALID_URL", "Enter a valid GitHub repository.", 422);
  const store = workspaceStore(scope);
  const source = `${repository.owner}/${repository.repo}`.toLowerCase();
  for (const [id, job] of jobs) {
    if (jobs.size < 100) break;
    if (job.snapshot.status !== "running") {
      jobs.delete(id);
      try {
        void workspaceStore(job.scope).delete("imports", id).catch(() => undefined);
      } catch {
        // The workspace may already have expired or reached capacity.
      }
    }
  }
  if ([...jobs.values()].filter((job) => job.snapshot.status === "running").length >= 3)
    throw new GitHubError("BUSY", "Too many imports are running. Try again later.", 429);
  if ([...jobs.values()].some((job) => job.scope === scope && job.source === source && job.snapshot.status === "running"))
    throw new GitHubError("BUSY", "An import for this repository is already running.", 409);
  const id = randomUUID();
  const job: Job = { scope, source, controller: new AbortController(), snapshot: { id, status: "running", stage: "metadata", bytes: 0, files: 0 } };
  jobs.set(id, job);
  void (async () => {
    try {
      const signal = credential ? AbortSignal.any([job.controller.signal, credential.signal]) : job.controller.signal;
      signal.throwIfAborted();
      const result = await importRepository(input, {
        branch, signal, ...(credential ? { token: credential.token } : {}),
        onProgress: (stage, progress) => {
          if (job.snapshot.status === "running") job.snapshot = { ...job.snapshot, stage, ...progress };
        },
      });
      signal.throwIfAborted();
      if (credential && !(await credential.authorize()))
        throw new GitHubError("AUTH_EXPIRED", "GitHub access expired. Reconnect and try again.", 401);
      signal.throwIfAborted();
      const snapshot = repositorySchema.parse(result);
      if (snapshot.isPrivate && !credential) throw new GitHubError("PRIVATE_UNAVAILABLE", "Connect your GitHub account to import private repositories.", 403);
      job.snapshot = { ...job.snapshot, stage: "saving" };
      await store.put("imports", id, snapshot);
      job.snapshot = { ...job.snapshot, status: "completed", repositoryId: snapshot.id };
    } catch (error) {
      if (job.controller.signal.aborted) {
        job.snapshot = { ...job.snapshot, status: "cancelled" };
      } else {
        job.snapshot = { ...job.snapshot, status: "failed", error: error instanceof GitHubError ? { code: error.code, message: error.message } : error instanceof Error && error.message === "WORKSPACE_CAPACITY" ? { code: "WORKSPACE_CAPACITY", message: "This workspace has reached its temporary storage limit. Close other repositories and try again." } : { code: "IMPORT_ERROR", message: "Could not import the repository." } };
      }
    }
  })();
  return job.snapshot;
}
