import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ restore: vi.fn() }));
vi.mock("./workspace", () => ({ restoreBrowserRepository: mocks.restore }));
import { BrowserRecoveryError, withBrowserMutation } from "./mutationLease";
afterEach(() => { vi.unstubAllGlobals(); mocks.restore.mockReset(); });
it("holds the lease through commit and releases it afterwards", async () => {
  const events: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    events.push(String(init.method));
    return init.method === "POST" ? Response.json({ token: "a".repeat(43) }) : new Response(null, { status: 204 });
  }));
  const value = await withBrowserMutation("42", "123", undefined, async (headers) => {
    expect(headers).toEqual({ "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "a".repeat(43) });
    events.push("commit");
    return "saved";
  });
  expect(value).toBe("saved");
  expect(events).toEqual(["POST", "commit", "DELETE"]);
});
it("restores the last browser bundle before releasing a failed mutation", async () => {
  const events: string[] = [];
  mocks.restore.mockImplementation(async () => { events.push("restore"); });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    events.push(String(init.method));
    return init.method === "POST" ? Response.json({ token: "a".repeat(43) }) : new Response(null, { status: 204 });
  }));
  await expect(withBrowserMutation("42", "123", undefined, async () => { throw new Error("quota"); })).rejects.toThrow("quota");
  expect(mocks.restore).toHaveBeenCalledWith("42", "123", "a".repeat(43));
  expect(events).toEqual(["POST", "restore", "DELETE"]);
});
it("reports recovery failure instead of claiming browser data was saved", async () => {
  mocks.restore.mockRejectedValue(new Error("busy"));
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => init.method === "POST" ? Response.json({ token: "a".repeat(43) }) : new Response(null, { status: 204 })));
  await expect(withBrowserMutation("42", "123", undefined, async () => { throw new Error("quota"); })).rejects.toBeInstanceOf(BrowserRecoveryError);
});
it("does not begin a mutation after the account changes", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: { code: "ACCOUNT_CHANGED" } }, { status: 409 })));
  const action = vi.fn();
  await expect(withBrowserMutation("42", "123", undefined, action)).rejects.toThrow("account changed");
  expect(action).not.toHaveBeenCalled();
  expect(mocks.restore).not.toHaveBeenCalled();
});
it("recovers the committed bundle before releasing after cancellation", async () => {
  const events: string[] = [];
  mocks.restore.mockImplementation(async () => { events.push("restore"); });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    events.push(String(init.method));
    return init.method === "POST" ? Response.json({ token: "a".repeat(43) }) : new Response(null, { status: 204 });
  }));
  const controller = new AbortController();
  const result = withBrowserMutation("42", "123", controller.signal, async (_headers, signal) => {
    controller.abort();
    signal?.throwIfAborted();
  });
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(events).toEqual(["POST", "restore", "DELETE"]);
});
