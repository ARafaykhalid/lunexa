// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("@/lib/browser/import", () => ({ runBrowserImport: mocks.run, cancelBrowserImport: vi.fn() }));
import { BranchSelector } from "./branchSelector";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); mocks.run.mockReset(); });
it("only requests private branches after an explicit user action", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ branches: ["main", "dev"], partial: false }));
  vi.stubGlobal("fetch", fetcher);
  render(<BranchSelector repoId="123" current="main" browserOwner="42" repositoryName="owner/repo" isPrivate />);
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Load private branches with my GitHub access" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  expect(fetcher.mock.calls[0]?.[0]).toBe("/api/repositories/123/branches?privateAccess=1");
  expect(fetcher.mock.calls[0]?.[1].headers).toEqual({ "X-Lunexa-Owner": "42" });
});
it("uses browser jobs for reimport without calling legacy reindex", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ branches: ["main"], partial: false }));
  vi.stubGlobal("fetch", fetcher);
  mocks.run.mockResolvedValue({ status: "cancelled" });
  render(<BranchSelector repoId="123" current="main" browserOwner="42" repositoryName="owner/repo" />);
  fireEvent.click(screen.getByRole("button", { name: "Re-import" }));
  await waitFor(() => expect(mocks.run).toHaveBeenCalledWith(expect.objectContaining({ owner: "42", repository: "owner/repo", branch: "main" })));
  expect(fetcher.mock.calls.every((call) => !String(call[0]).endsWith("/reindex"))).toBe(true);
});
