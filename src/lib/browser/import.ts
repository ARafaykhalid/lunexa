import { z } from "zod";
import { repositorySchema } from "@/schemas/repository";
import { browserImportBaseline, saveBrowserRepositoryIfUnchanged, type ImportBaseline } from "./repositoryStore";
import { parseGitHubRepository } from "@/lib/github/parseUrl";
import { withBrowserMutation } from "./mutationLease";

const jobSchema = z.object({
  id: z.uuid(),
  status: z.enum(["running", "completed", "failed", "cancelled"]),
  stage: z.enum(["metadata", "archive", "saving"]),
  bytes: z.number().nonnegative(),
  files: z.number().nonnegative(),
  totalBytes: z.number().nonnegative().optional(),
  repositoryId: z.string().regex(/^\d{1,20}$/).optional(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
});
const responseSchema = z.object({ job: jobSchema });
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
export type BrowserImportJob = z.infer<typeof jobSchema>;

async function readJob(response: Response): Promise<BrowserImportJob> {
  const value: unknown = await response.json();
  if (!response.ok)
    throw new Error(errorSchema.safeParse(value).data?.error.message ?? "Could not follow the import.");
  const parsed = responseSchema.safeParse(value);
  if (!parsed.success) throw new Error("The import returned an invalid response.");
  return parsed.data.job;
}

export async function startBrowserImport(owner: string, repository: string, branch?: string, signal?: AbortSignal, privateAccess = false) {
  return readJob(await fetch("/api/workspace/import", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Lunexa-Owner": owner },
    body: JSON.stringify({ repository, ...(branch === undefined ? {} : { branch }), ...(privateAccess ? { privateAccess: true } : {}) }),
    signal,
  }));
}
export async function readBrowserImport(owner: string, id: string, signal?: AbortSignal) {
  return readJob(await fetch(`/api/workspace/import/${encodeURIComponent(id)}`, {
    cache: "no-store", headers: { "X-Lunexa-Owner": owner }, signal,
  }));
}
export async function cancelBrowserImport(owner: string, id: string, signal?: AbortSignal) {
  const response = await fetch(`/api/workspace/import/${encodeURIComponent(id)}`, {
    method: "DELETE", headers: { "X-Lunexa-Owner": owner }, signal,
  });
  if (!response.ok) {
    const value: unknown = await response.json();
    throw new Error(errorSchema.safeParse(value).data?.error.message ?? "Could not cancel the import.");
  }
}

/** The old browser snapshot remains intact until the new snapshot commits. */
export async function commitBrowserImport(owner: string, job: BrowserImportJob, baseline: ImportBaseline, signal?: AbortSignal) {
  if (job.status !== "completed" || !job.repositoryId)
    throw new Error("The import has not completed.");
  return withBrowserMutation(owner, job.repositoryId, signal, async (headers, operationSignal) => {
  const response = await fetch(`/api/workspace/import/${encodeURIComponent(job.id)}/snapshot`, {
    cache: "no-store", headers, signal: operationSignal,
  });
  const value: unknown = await response.json();
  const parsed = z.object({ repository: repositorySchema }).safeParse(value);
  if (!response.ok || !parsed.success || parsed.data.repository.id !== job.repositoryId)
    throw new Error("Could not retrieve the imported snapshot.");
  operationSignal?.throwIfAborted();
  const lease = await fetch("/api/workspace/lease", { headers, cache: "no-store", signal: operationSignal });
  if (!lease.ok) throw new Error("The workspace lease expired. Start the import again.");
  try {
    await saveBrowserRepositoryIfUnchanged(owner, parsed.data.repository, baseline);
  } catch (error) {
    if (error instanceof DOMException && error.name === "QuotaExceededError")
      throw new Error("Browser storage is full. Free space and retry saving the import.");
    throw error;
  }
  }, false);
}

/** Complete a public import only after the browser has committed its snapshot. */
export async function runBrowserImport(options: {
  owner: string;
  repository: string;
  branch?: string;
  privateAccess?: boolean;
  signal?: AbortSignal;
  onProgress?: (job: BrowserImportJob) => void;
}): Promise<BrowserImportJob> {
  const { owner, repository, branch, privateAccess, signal, onProgress } = options;
  signal?.throwIfAborted();
  const parsedRepository = parseGitHubRepository(repository);
  if (!parsedRepository) throw new Error("Enter a valid GitHub repository.");
  const baseline = await browserImportBaseline(owner, `${parsedRepository.owner}/${parsedRepository.repo}`);
  signal?.throwIfAborted();
  let job = await startBrowserImport(owner, repository, branch, signal, privateAccess);
  const id = job.id;
  const report = () => onProgress?.(job);
  if (job.status !== "completed") report();
  try {
    while (job.status === "running") {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, 700);
        const abort = () => { clearTimeout(timer); reject(signal?.reason ?? new DOMException("Aborted", "AbortError")); };
        if (signal?.aborted) abort();
        else signal?.addEventListener("abort", abort, { once: true });
      });
      const next = await readBrowserImport(owner, id, signal);
      if (next.id !== id) throw new Error("The import returned an invalid job.");
      job = next;
      if (job.status !== "completed") report();
    }
    if (job.status === "failed") throw new Error(job.error?.message ?? "Import failed. Try again.");
    if (job.status === "completed") {
      await commitBrowserImport(owner, job, baseline, signal);
      report();
    }
    return job;
  } catch (error) {
    if (signal?.aborted && job.status === "running") {
      // The caller's abort signal cannot be reused for cleanup.
      void cancelBrowserImport(owner, id, AbortSignal.timeout(5000)).catch(() => undefined);
    }
    throw error;
  }
}
