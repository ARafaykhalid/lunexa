import "server-only";
import { randomUUID } from "node:crypto";
import { getGitHubToken } from "@/lib/github/token";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { GitHubError } from "@/lib/github/client";
import { parseGitHubRepository } from "@/lib/github/parseUrl";
import { importRepository } from "@/lib/github/importRepository";
import { storage } from "@/lib/storage";
import { repositorySchema } from "@/schemas/repository";

export interface JobSnapshot {
  id: string;
  status: "running" | "completed" | "failed" | "cancelled";
  stage: "metadata" | "archive" | "saving";
  bytes: number;
  files: number;
  totalBytes?: number;
  repositoryId?: string;
  error?: { code: string; message: string };
}
interface Job {
  snapshot: JobSnapshot;
  controller: AbortController;
  sourceKey: string;
}
const globalJobs = globalThis as typeof globalThis & {
  repolensJobs?: Map<string, Job>;
  repolensRemovals?: Set<string>;
};
const jobs = (globalJobs.repolensJobs ??= new Map<string, Job>());
const removals = (globalJobs.repolensRemovals ??= new Set<string>());
function sourceKey(input: string) {
  const parsed = parseGitHubRepository(input);
  return parsed
    ? `${parsed.owner}/${parsed.repo}`.toLowerCase()
    : input.toLowerCase();
}
/** Reserve deletion so an in-flight or new import cannot recreate a removed repository. */
export function beginRepositoryRemoval(input: string): (() => void) | null {
  const key = sourceKey(input);
  if (
    removals.has(key) ||
    [...jobs.values()].some(
      (job) => job.snapshot.status === "running" && job.sourceKey === key,
    )
  )
    return null;
  removals.add(key);
  return () => {
    removals.delete(key);
  };
}

export function getJob(id: string): JobSnapshot | undefined {
  return jobs.get(id)?.snapshot;
}
export function cancelJob(id: string): "cancelled" | "saving" | "not_found" {
  const job = jobs.get(id);
  if (!job) return "not_found";
  if (job.snapshot.status !== "running") return "cancelled";
  if (job.snapshot.stage === "saving") return "saving";
  job.controller.abort();
  job.snapshot = { ...job.snapshot, status: "cancelled" };
  return "cancelled";
}
export function startImport(input: string, branch?: string): JobSnapshot {
  for (const [id, job] of jobs)
    if (jobs.size >= 100 && job.snapshot.status !== "running") jobs.delete(id);
  if (
    [...jobs.values()].filter((job) => job.snapshot.status === "running")
      .length >= 3
  )
    throw new GitHubError(
      "BUSY",
      "Too many imports are running. Try again when one finishes.",
      429,
    );
  const key = sourceKey(input);
  if (
    removals.has(key) ||
    [...jobs.values()].some(
      (job) => job.snapshot.status === "running" && job.sourceKey === key,
    )
  )
    throw new GitHubError(
      "BUSY",
      "An import for this repository is already running.",
      409,
    );
  const id = randomUUID();
  const job: Job = {
    sourceKey: key,
    snapshot: { id, status: "running", stage: "metadata", bytes: 0, files: 0 },
    controller: new AbortController(),
  };
  jobs.set(id, job);
  void (async () => {
    try {
      const repo = await importRepository(input, {
        token: await getGitHubToken(),
        branch,
        signal: job.controller.signal,
        onProgress: (stage, progress) => {
          if (job.snapshot.status === "running")
            job.snapshot = { ...job.snapshot, stage, ...progress };
        },
      });
      job.controller.signal.throwIfAborted();
      const valid = repositorySchema.parse(repo);
      const release = acquireConversationLock(valid.id);
      if (!release)
        throw new GitHubError(
          "BUSY",
          "A conversation action is in progress. Try importing again when it finishes.",
          409,
        );
      try {
        job.snapshot = { ...job.snapshot, stage: "saving" };
        await storage.put("repos", valid.id, valid);
        job.snapshot = {
          ...job.snapshot,
          status: "completed",
          repositoryId: valid.id,
        };
      } finally {
        release();
      }
    } catch (error) {
      if (job.controller.signal.aborted) {
        job.snapshot = { ...job.snapshot, status: "cancelled" };
        return;
      }
      job.snapshot = {
        ...job.snapshot,
        status: "failed",
        error:
          error instanceof GitHubError
            ? { code: error.code, message: error.message }
            : {
                code: "IMPORT_ERROR",
                message:
                  "Could not save the repository. Check your storage and try again.",
              },
      };
    }
  })();
  return job.snapshot;
}
