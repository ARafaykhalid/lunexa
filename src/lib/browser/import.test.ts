import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("./repositoryStore", () => ({ saveBrowserRepositoryIfUnchanged: mocks.save, browserImportBaseline: async () => ({ key: "42:owner/repo", version: "v1" }) }));
vi.mock("./mutationLease", () => ({ withBrowserMutation: async (owner: string, _repoId: string, signal: AbortSignal | undefined, action: (headers: Record<string, string>, signal?: AbortSignal) => Promise<unknown>) => action({ "X-Lunexa-Owner": owner, "X-Lunexa-Restore": "a".repeat(43) }, signal) }));
import { commitBrowserImport, startBrowserImport, runBrowserImport } from "./import";

const snapshot = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
const job = { id: "a260b040-8a1b-4481-af25-6e7752ab8c1a", status: "completed" as const, stage: "saving" as const, bytes: 1, files: 1, repositoryId: "123" };
const baseline = { key: "42:owner/repo", version: "v1" };
afterEach(() => { vi.unstubAllGlobals(); mocks.save.mockReset(); });
it("saves the exact completed job's snapshot under the initiating account", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ repository: snapshot })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  await commitBrowserImport("42", job, baseline);
  expect(fetcher).toHaveBeenCalledWith(`/api/workspace/import/${job.id}/snapshot`, expect.objectContaining({ headers: { "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "a".repeat(43) } }));
  expect(mocks.save).toHaveBeenCalledWith("42", snapshot, baseline);
});
it("does not overwrite the browser snapshot if the import is incomplete or mismatched", async () => {
  await expect(commitBrowserImport("42", { ...job, status: "running" }, baseline)).rejects.toThrow("not completed");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ repository: { ...snapshot, id: "456" } })));
  await expect(commitBrowserImport("42", job, baseline)).rejects.toThrow("Could not retrieve");
  expect(mocks.save).not.toHaveBeenCalled();
});
it("reports browser quota failures and preserves the original error for other failures", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ repository: snapshot })).mockResolvedValueOnce(new Response(null, { status: 204 })));
  mocks.save.mockRejectedValue(new DOMException("full", "QuotaExceededError"));
  await expect(commitBrowserImport("42", job, baseline)).rejects.toThrow("Browser storage is full");
});
it("passes account and branch to the import request", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ job }));
  vi.stubGlobal("fetch", fetcher);
  await expect(startBrowserImport("42", "owner/repo", "dev")).resolves.toEqual(job);
  expect(fetcher).toHaveBeenCalledWith("/api/workspace/import", expect.objectContaining({ body: JSON.stringify({ repository: "owner/repo", branch: "dev" }), headers: expect.objectContaining({ "X-Lunexa-Owner": "42" }) }));
});
it("reports job progress and only resolves after the browser save finishes", async () => {
  const running = { ...job, status: "running", stage: "archive", repositoryId: undefined };
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ job: running })).mockResolvedValueOnce(Response.json({ job })).mockResolvedValueOnce(Response.json({ repository: snapshot })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  const progress = vi.fn();
  let finish: (() => void) | undefined;
  mocks.save.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
  let done = false;
  const result = runBrowserImport({ owner: "42", repository: "owner/repo", onProgress: progress }).then((value) => { done = true; return value; });
  await vi.waitFor(() => expect(mocks.save).toHaveBeenCalled(), { timeout: 2000 });
  expect(done).toBe(false);
  expect(progress.mock.calls.map(([value]) => value.status)).toEqual(["running"]);
  finish?.();
  await expect(result).resolves.toEqual(job);
  expect(progress.mock.calls.map(([value]) => value.status)).toEqual(["running", "completed"]);
});
it("cancels the remote job when polling is aborted", async () => {
  const running = { ...job, status: "running", stage: "archive", repositoryId: undefined };
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ job: running })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  const controller = new AbortController();
  const result = runBrowserImport({ owner: "42", repository: "owner/repo", signal: controller.signal, onProgress: () => controller.abort() });
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(fetcher.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ method: "DELETE" }));
  expect(mocks.save).not.toHaveBeenCalled();
});
