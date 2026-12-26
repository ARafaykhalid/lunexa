import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ bundle: vi.fn(), list: vi.fn() }));
vi.mock("./repositoryStore", () => ({ getBrowserBundle: mocks.bundle, listBrowserRepositories: mocks.list }));
import { restoreBrowserRepository, restoreBrowserWorkspace } from "./workspace";
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); mocks.bundle.mockReset(); mocks.list.mockReset(); });
it("refuses to restore after an account switch before requesting a lease", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ owner: "43" }));
  vi.stubGlobal("fetch", fetcher);
  await expect(restoreBrowserWorkspace(undefined, "42")).rejects.toThrow("account changed");
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toBe("/api/workspace");
});
it("renews a restore lease while loading a long browser workspace", async () => {
  vi.useFakeTimers();
  let finish!: (value: unknown[]) => void;
  mocks.list.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const fetcher = vi.fn((url: string, init: RequestInit = {}) => {
    if (url === "/api/workspace" && !init.method) return Promise.resolve(Response.json({ owner: "42" }));
    if (url === "/api/workspace/lease" && init.method === "POST") return Promise.resolve(Response.json({ token: "x".repeat(43) }));
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  vi.stubGlobal("fetch", fetcher);
  const restoring = restoreBrowserWorkspace(undefined, "42");
  await vi.waitFor(() => expect(mocks.list).toHaveBeenCalled());
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetcher).toHaveBeenCalledWith("/api/workspace/lease", expect.objectContaining({ method: "PATCH", headers: expect.objectContaining({ "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "x".repeat(43) }) }));
  finish([]);
  expect((await restoring).owner).toBe("42");
});
it("rolls temporary state back to the committed browser bundle under the same lease", async () => {
  const bundle = { repository: { id: "123" }, artifacts: [] };
  mocks.bundle.mockResolvedValue(bundle);
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  await restoreBrowserRepository("42", "123", "lease-token");
  expect(mocks.bundle).toHaveBeenCalledWith("42", "123");
  expect(fetcher).toHaveBeenCalledWith("/api/workspace", expect.objectContaining({ body: JSON.stringify(bundle), headers: expect.objectContaining({ "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "lease-token" }) }));
});
it("retries rollback only while a same-lease operation is still finishing", async () => {
  mocks.bundle.mockResolvedValue({ repository: { id: "123" }, artifacts: [] });
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ error: { code: "BUSY" } }, { status: 409 })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  await restoreBrowserRepository("42", "123", "lease-token");
  expect(fetcher).toHaveBeenCalledTimes(2);
  fetcher.mockReset().mockResolvedValue(Response.json({ error: { code: "ACCOUNT_CHANGED" } }, { status: 409 }));
  await expect(restoreBrowserRepository("42", "123", "lease-token")).rejects.toThrow("Could not restore");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
