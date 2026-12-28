// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ list: vi.fn(), run: vi.fn(), restore: vi.fn() }));
vi.mock("@/lib/browser/repositoryStore", () => ({ listBrowserRepositories: mocks.list, deleteBrowserRepository: vi.fn() }));
vi.mock("@/lib/browser/import", () => ({ runBrowserImport: mocks.run, cancelBrowserImport: vi.fn() }));
vi.mock("@/lib/browser/workspace", () => ({ restoreBrowserWorkspace: mocks.restore }));
vi.mock("@/lib/browser/mutationLease", () => ({ withBrowserMutation: vi.fn() }));
import { RepositoryLookup } from "./repositoryLookup";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); mocks.list.mockReset(); mocks.run.mockReset(); mocks.restore.mockReset(); });
it("imports and refreshes through browser storage without calling legacy endpoints", async () => {
  mocks.list.mockResolvedValue([]);
  mocks.run.mockResolvedValue({ status: "completed", id: "a260b040-8a1b-4481-af25-6e7752ab8c1a", stage: "saving", bytes: 0, files: 0, repositoryId: "123" });
  mocks.restore.mockResolvedValue({ owner: "anonymous", repositories: [] });
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<RepositoryLookup browserOwner="anonymous" />);
  fireEvent.change(screen.getByLabelText("GitHub repository URL or owner/repository"), { target: { value: "owner/repo" } });
  fireEvent.submit(screen.getByLabelText("GitHub repository URL or owner/repository").closest("form")!);
  await waitFor(() => expect(mocks.restore).toHaveBeenCalledWith(expect.any(AbortSignal), "anonymous"));
  expect(mocks.run).toHaveBeenCalledWith(expect.objectContaining({ owner: "anonymous", repository: "owner/repo" }));
  expect(fetcher).not.toHaveBeenCalled();
});
it("announces an import error and associates it with the repository field", async () => {
  mocks.list.mockResolvedValue([]);
  mocks.run.mockRejectedValue(new Error("Repository not found."));
  render(<RepositoryLookup browserOwner="anonymous" />);
  const input = screen.getByLabelText("GitHub repository URL or owner/repository");
  fireEvent.change(input, { target: { value: "owner/missing" } });
  fireEvent.submit(input.closest("form")!);
  expect((await screen.findByRole("alert")).textContent).toBe("Repository not found.");
  expect(input.getAttribute("aria-describedby")).toBe("repository-error");
});
it("uses per-session private access only after the user opts in", async () => {
  mocks.list.mockResolvedValue([]);
  mocks.run.mockResolvedValue({ status: "completed", id: "a260b040-8a1b-4481-af25-6e7752ab8c1a", stage: "saving", bytes: 0, files: 0, repositoryId: "123" });
  mocks.restore.mockResolvedValue({ owner: "42", repositories: [] });
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  render(<RepositoryLookup browserOwner="42" />);
  fireEvent.change(screen.getByLabelText("GitHub repository URL or owner/repository"), { target: { value: "owner/private" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Use my connected GitHub access for this import" }));
  fireEvent.click(screen.getByRole("button", { name: "Import repository" }));
  await waitFor(() => expect(mocks.run).toHaveBeenCalledWith(expect.objectContaining({ owner: "42", repository: "owner/private", privateAccess: true })));
  await waitFor(() => expect(fetcher).toHaveBeenCalledWith("/api/recent", expect.objectContaining({ headers: expect.objectContaining({ "X-Lunexa-Owner": "42" }) })));
  expect(fetcher.mock.calls.every((call) => call[0] !== "/api/repositories")).toBe(true);
});
