import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ importRepository: vi.fn(), put: vi.fn() }));
vi.mock("@/lib/github/importRepository", () => ({
  importRepository: mocks.importRepository,
}));
vi.mock("@/lib/storage", () => ({ storage: { put: mocks.put } }));
vi.mock("@/lib/github/token", () => ({
  getGitHubToken: async () => undefined,
}));
import { beginRepositoryRemoval, cancelJob, getJob, startImport } from "./jobs";

beforeEach(() => {
  mocks.importRepository.mockReset();
  mocks.put.mockReset();
});
it("cancels a running job before it writes anything", async () => {
  mocks.importRepository.mockImplementation(
    (_input, options: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) =>
        options.signal.addEventListener("abort", () =>
          reject(new Error("aborted")),
        ),
      ),
  );
  const job = startImport("owner/repo");
  expect(cancelJob(job.id)).toBe("cancelled");
  await vi.waitFor(() => expect(getJob(job.id)?.status).toBe("cancelled"));
  expect(mocks.put).not.toHaveBeenCalled();
});
it("finishes only after saving and refuses cancellation during the atomic save", async () => {
  mocks.importRepository.mockResolvedValue({
    id: "123",
    fullName: "owner/repo",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: null,
    importedAt: new Date().toISOString(),
    partial: false,
    warnings: [],
    files: [],
  });
  let finish: (() => void) | undefined;
  mocks.put.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const job = startImport("owner/repo");
  await vi.waitFor(() => expect(getJob(job.id)?.stage).toBe("saving"));
  expect(cancelJob(job.id)).toBe("saving");
  finish?.();
  await vi.waitFor(() => expect(getJob(job.id)?.status).toBe("completed"));
});

it("serializes removal against repository imports", async () => {
  const release = beginRepositoryRemoval("owner/locked");
  expect(release).toBeTypeOf("function");
  expect(() => startImport("owner/locked")).toThrow("already running");
  release?.();
  mocks.importRepository.mockImplementation(
    (_input, options: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) =>
        options.signal.addEventListener("abort", () =>
          reject(new Error("aborted")),
        ),
      ),
  );
  const job = startImport("owner/locked");
  expect(beginRepositoryRemoval("owner/locked")).toBeNull();
  cancelJob(job.id);
});
