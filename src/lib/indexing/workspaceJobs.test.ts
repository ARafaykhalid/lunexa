import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ importRepository: vi.fn(), put: vi.fn() }));
vi.mock("@/lib/github/importRepository", () => ({ importRepository: mocks.importRepository }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceStore: () => ({ put: mocks.put }) }));
import { cancelWorkspaceJob, getWorkspaceJob, startWorkspaceImport } from "./workspaceJobs";

const snapshot = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
beforeEach(() => { mocks.importRepository.mockReset(); mocks.put.mockReset(); });
it("isolates jobs and cancellation between accounts and does not send a shared token", async () => {
  mocks.importRepository.mockImplementation((_input, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new Error("aborted")))));
  const job = startWorkspaceImport("1:browser", "owner/repo");
  expect(getWorkspaceJob("2:browser", job.id)).toBeUndefined();
  expect(cancelWorkspaceJob("2:browser", job.id)).toBe("not_found");
  expect(mocks.importRepository.mock.calls[0]?.[1]).not.toHaveProperty("token");
  expect(cancelWorkspaceJob("1:browser", job.id)).toBe("cancelled");
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("cancelled"));
  expect(mocks.put).not.toHaveBeenCalled();
});
it("keeps the import in temporary storage and completes after the write", async () => {
  mocks.importRepository.mockResolvedValue(snapshot);
  const job = startWorkspaceImport("1:browser", "owner/repo");
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("completed"));
  expect(mocks.put).toHaveBeenCalledWith("imports", job.id, snapshot);
});
it("does not save private repositories on the public import path", async () => {
  mocks.importRepository.mockResolvedValue({ ...snapshot, isPrivate: true });
  const job = startWorkspaceImport("1:browser", "owner/repo");
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("failed"));
  expect(mocks.put).not.toHaveBeenCalled();
});
it("imports private source only with the explicitly supplied session credential", async () => {
  const controller = new AbortController();
  mocks.importRepository.mockResolvedValue({ ...snapshot, isPrivate: true });
  const job = startWorkspaceImport("1:browser", "owner/private", undefined, { token: "synthetic-token", signal: controller.signal, authorize: async () => true });
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("completed"));
  expect(mocks.importRepository.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ token: "synthetic-token" }));
  expect(mocks.put).toHaveBeenCalledWith("imports", job.id, expect.objectContaining({ isPrivate: true }));
  expect(getWorkspaceJob("1:browser", job.id)).not.toHaveProperty("token");
});
it("does not save a private import after its session credential is revoked", async () => {
  const controller = new AbortController();
  let finish: ((value: unknown) => void) | undefined;
  mocks.importRepository.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const job = startWorkspaceImport("1:browser", "owner/private", undefined, { token: "synthetic-token", signal: controller.signal, authorize: async () => true });
  controller.abort();
  finish?.({ ...snapshot, isPrivate: true });
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("failed"));
  expect(mocks.put).not.toHaveBeenCalled();
});
it("does not save private source when the session was remotely revoked", async () => {
  mocks.importRepository.mockResolvedValue({ ...snapshot, isPrivate: true });
  const job = startWorkspaceImport("1:browser", "owner/private", undefined, { token: "synthetic-token", signal: new AbortController().signal, authorize: async () => false });
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("failed"));
  expect(getWorkspaceJob("1:browser", job.id)?.error?.code).toBe("AUTH_EXPIRED");
  expect(mocks.put).not.toHaveBeenCalled();
});
it("reports temporary workspace capacity when staging an import fails", async () => {
  mocks.importRepository.mockResolvedValue(snapshot);
  mocks.put.mockRejectedValue(new Error("WORKSPACE_CAPACITY"));
  const job = startWorkspaceImport("1:browser", "owner/capacity");
  await vi.waitFor(() => expect(getWorkspaceJob("1:browser", job.id)?.status).toBe("failed"));
  expect(getWorkspaceJob("1:browser", job.id)?.error?.code).toBe("WORKSPACE_CAPACITY");
});
