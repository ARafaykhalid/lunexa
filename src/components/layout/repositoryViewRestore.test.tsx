// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ restore: vi.fn() }));
vi.mock("@/lib/browser/workspace", () => ({ restoreBrowserWorkspace: mocks.restore }));
import { RepositoryView } from "./repositoryView";

afterEach(() => { cleanup(); mocks.restore.mockReset(); vi.unstubAllGlobals(); });
it("does not mount repository requests until browser restoration succeeds", async () => {
  mocks.restore.mockRejectedValue(new Error("The account changed."));
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<RepositoryView repoId="123" browserOwner="42" />);
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
  expect(mocks.restore).toHaveBeenCalledWith(expect.any(AbortSignal), "42");
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(mocks.restore).toHaveBeenCalledTimes(2));
  expect(fetcher).not.toHaveBeenCalled();
});
