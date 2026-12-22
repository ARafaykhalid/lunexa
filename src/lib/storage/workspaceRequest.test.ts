import { expect, it, vi } from "vitest";
vi.mock("./workspaceStorage", () => ({ workspaceId: async () => `42:${"w".repeat(43)}` }));
import { withWorkspaceRequest } from "./workspaceRequest";
import { beginWorkspaceRestore, endWorkspaceRestore } from "./workspaceCoordination";
const scope = `42:${"w".repeat(43)}`;
const request = (owner: string, signal?: AbortSignal) => new Request("http://localhost/", { headers: { "X-Lunexa-Owner": owner }, signal });
it("rejects a changed account before invoking the handler", async () => {
  const handler = vi.fn();
  expect((await withWorkspaceRequest(request("43"), handler)).status).toBe(409);
  expect(handler).not.toHaveBeenCalled();
});
it("holds the operation until a streaming response ends or is cancelled", async () => {
  let source!: ReadableStreamDefaultController<Uint8Array>;
  const response = await withWorkspaceRequest(request("42"), async () => new Response(new ReadableStream({ start(c) { source = c; } })));
  expect(beginWorkspaceRestore(scope)).toBeNull();
  source.enqueue(new TextEncoder().encode("hello"));
  source.close();
  expect(await response.text()).toBe("hello");
  const token = beginWorkspaceRestore(scope)!;
  expect(token).toBeTruthy();
  expect((await withWorkspaceRequest(request("42"), async () => new Response())).status).toBe(409);
  expect(endWorkspaceRestore(scope, token)).toBe(true);
  const stream = await withWorkspaceRequest(request("42"), async () => new Response(new ReadableStream({})));
  await stream.body!.cancel();
  const next = beginWorkspaceRestore(scope)!;
  expect(endWorkspaceRestore(scope, next)).toBe(true);
});
it("allows only the exclusive lease holder to execute a guarded request", async () => {
  const token = beginWorkspaceRestore(scope)!;
  const wrong = new Request("http://localhost/", { headers: { "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "wrong" } });
  expect((await withWorkspaceRequest(wrong, async () => new Response())).status).toBe(409);
  const authorised = new Request("http://localhost/", { headers: { "X-Lunexa-Owner": "42", "X-Lunexa-Restore": token } });
  const response = await withWorkspaceRequest(authorised, async () => Response.json({ ok: true }));
  expect(await response.json()).toEqual({ ok: true });
  expect(endWorkspaceRestore(scope, token)).toBe(true);
  expect((await withWorkspaceRequest(authorised, async () => new Response())).status).toBe(409);
});
it("releases on handler errors and aborted requests", async () => {
  await expect(withWorkspaceRequest(request("42"), async () => { throw new Error("failed"); })).rejects.toThrow("failed");
  const controller = new AbortController();
  await withWorkspaceRequest(request("42", controller.signal), async () => new Response(new ReadableStream({})));
  expect(beginWorkspaceRestore(scope)).toBeNull();
  controller.abort();
  await vi.waitFor(() => {
    const token = beginWorkspaceRestore(scope);
    expect(token).toBeTruthy();
    expect(endWorkspaceRestore(scope, token!)).toBe(true);
  });
});
it("cancels abandoned streams and holds the lease until cancellation completes", async () => {
  vi.useFakeTimers();
  try {
    let finishCancel!: () => void;
    const cancelled = vi.fn(() => new Promise<void>((resolve) => { finishCancel = resolve; }));
    await withWorkspaceRequest(request("42"), async () => new Response(new ReadableStream({ cancel: cancelled })));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(cancelled).toHaveBeenCalledOnce();
    expect(beginWorkspaceRestore(scope)).toBeNull();
    finishCancel();
    await vi.advanceTimersByTimeAsync(0);
    const token = beginWorkspaceRestore(scope)!;
    expect(token).toBeTruthy();
    expect(endWorkspaceRestore(scope, token)).toBe(true);
  } finally { vi.useRealTimers(); }
});
