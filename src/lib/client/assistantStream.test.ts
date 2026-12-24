import { expect, it, vi } from "vitest";
import { readAssistantStream } from "./assistantStream";
it("handles split SSE frames and returns only the validated answer", async () => {
  const text =
    'event: progress\ndata: {"received":12}\n\nevent: answer\ndata: {"answer":{"claims":[],"uncertainty":"","discardedCitations":0}}\n\n';
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, 17));
      controller.enqueue(bytes.slice(17, 61));
      controller.enqueue(bytes.slice(61));
      controller.close();
    },
  });
  const progress = vi.fn();
  const answer = await readAssistantStream(
    new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
    progress,
  );
  expect(progress).toHaveBeenCalledWith(12);
  expect(answer.claims).toEqual([]);
});
it("surfaces safe errors from the stream", async () => {
  const response = new Response(
    'event: error\ndata: {"error":{"message":"Consent required."}}\n\n',
    { headers: { "Content-Type": "text/event-stream" } },
  );
  await expect(readAssistantStream(response, () => undefined)).rejects.toThrow(
    "Consent required.",
  );
});
it("emits source-checked claim events and resets provisional claims on retry", async () => {
  const text = 'event: claim\ndata: {"claim":{"text":"First","citations":[{"path":"src/a.ts","startLine":1,"endLine":1}]}}\n\nevent: reset\ndata: {}\n\nevent: claim\ndata: {"claim":{"text":"Second","citations":[{"path":"src/b.ts","startLine":2,"endLine":2}]}}\n\nevent: answer\ndata: {"answer":{"claims":[],"uncertainty":"","discardedCitations":0}}\n\n';
  const claims = vi.fn();
  const reset = vi.fn();
  await readAssistantStream(new Response(text, { headers: { "Content-Type": "text/event-stream" } }), () => undefined, claims, reset);
  expect(claims.mock.calls.map(([claim]) => claim.text)).toEqual(["First", "Second"]);
  expect(reset).toHaveBeenCalledTimes(1);
});
it("rejects malformed streamed claims", async () => {
  const response = new Response('event: claim\ndata: {"claim":{"text":"Unsafe","citations":[]}}\n\n', { headers: { "Content-Type": "text/event-stream" } });
  const claim = vi.fn();
  await expect(readAssistantStream(response, () => undefined, claim)).rejects.toThrow("invalid stream");
  expect(claim).not.toHaveBeenCalled();
});
