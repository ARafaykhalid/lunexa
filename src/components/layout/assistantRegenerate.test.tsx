// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), mutation: vi.fn() }));
vi.mock("@/lib/browser/repositoryStore", () => ({ saveBrowserArtifact: mocks.save, deleteBrowserArtifact: vi.fn() }));
vi.mock("@/lib/browser/mutationLease", () => ({ BrowserRecoveryError: class extends Error {}, withBrowserMutation: mocks.mutation }));
import { Assistant } from "./assistant";

const date = "2026-01-01T00:00:00.000Z";
const id = "de1d5c4a-bd20-4cae-9f96-502d65428c41";
const turnId = "de1d5c4a-bd20-4cae-9f96-502d65428c42";
const answer = (text: string) => ({ claims: [{ text, citations: [{ path: "a.ts", startLine: 1, endLine: 1 }] }], uncertainty: "", discardedCitations: 0 });
const base = { id, repoId: "123", title: "Question", createdAt: date, updatedAt: date, snapshotAt: date, turns: [] };
const prior = { ...base, turns: [{ question: "Where?", answer: answer("Old"), turnId, turnVersion: 1, reference: { path: "a.ts", line: 1 } }] };
const updated = { ...base, turns: [{ ...prior.turns[0], answer: answer("New"), turnVersion: 2 }] };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); mocks.save.mockReset(); mocks.mutation.mockReset(); });

it("regenerates the latest turn under the owner lease and commits before displaying", async () => {
  mocks.mutation.mockImplementation(async (_owner, _repo, signal, action) => action({ "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "lease" }, signal));
  mocks.save.mockResolvedValue(undefined);
  let readCount = 0;
  let askCount = 0;
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/ai/status") return Response.json({ configured: true });
    if (url.endsWith("/conversations") && init?.method === "POST") return Response.json({ conversation: base });
    if (url.endsWith("/conversations")) return Response.json({ conversations: [] });
    if (url.endsWith("/ask")) { askCount++; return new Response(`event: answer\ndata: ${JSON.stringify({ answer: answer(askCount === 1 ? "Old" : "New") })}\n\n`, { headers: { "Content-Type": "text/event-stream" } }); }
    return Response.json({ conversation: ++readCount === 1 ? prior : updated });
  });
  vi.stubGlobal("fetch", fetcher);
  render(<Assistant repoId="123" browserOwner="42" isPrivate={false} snapshotAt={date} onOpen={() => undefined} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Ask" }).hasAttribute("disabled")).toBe(false));
  fireEvent.change(screen.getByLabelText("Question about this repository"), { target: { value: "Where?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  fireEvent.click(await screen.findByRole("button", { name: "Regenerate answer" }));
  expect(await screen.findByText("New")).toBeTruthy();
  const calls = fetcher.mock.calls.filter(([url]) => url.endsWith("/ask"));
  expect(calls).toHaveLength(2);
  expect(JSON.parse(String(calls[1]?.[1]?.body))).toEqual({ operation: "regenerate", sessionId: id, expectedLastTurnId: turnId, expectedLastTurnVersion: 1, consent: false });
  expect(calls[1]?.[1]?.headers).toEqual(expect.objectContaining({ "X-Lunexa-Owner": "42", "X-Lunexa-Restore": "lease" }));
  expect(mocks.save).toHaveBeenLastCalledWith("42", { kind: "conversation", value: updated });
});

it("does not offer regeneration for an older turn without metadata", async () => {
  mocks.mutation.mockImplementation(async (_owner, _repo, signal, action) => action({}, signal));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/ai/status") return Response.json({ configured: true });
    if (url.endsWith("/conversations") && init?.method === "POST") return Response.json({ conversation: base });
    if (url.endsWith("/conversations")) return Response.json({ conversations: [] });
    if (url.endsWith("/ask")) return new Response(`event: answer\ndata: ${JSON.stringify({ answer: answer("Old") })}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
    return Response.json({ conversation: { ...base, turns: [{ question: "Where?", answer: answer("Old") }] } });
  }));
  render(<Assistant repoId="123" isPrivate={false} snapshotAt={date} onOpen={() => undefined} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Ask" }).hasAttribute("disabled")).toBe(false));
  fireEvent.change(screen.getByLabelText("Question about this repository"), { target: { value: "Where?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  expect(await screen.findByText("Old")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Regenerate answer" })).toBeNull();
});
it("keeps the original answer and blocks duplicate requests when regeneration fails", async () => {
  mocks.mutation.mockImplementation(async (_owner, _repo, signal, action) => action({}, signal));
  let rejectAnswer!: (reason: Error) => void;
  const pending = new Promise<Response>((_resolve, reject) => { rejectAnswer = reject; });
  let asks = 0;
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/ai/status") return Response.json({ configured: true });
    if (url.endsWith("/conversations") && init?.method === "POST") return Response.json({ conversation: base });
    if (url.endsWith("/conversations")) return Response.json({ conversations: [] });
    if (url.endsWith("/ask")) {
      if (++asks === 2) return pending;
      return new Response(`event: answer\ndata: ${JSON.stringify({ answer: answer("Old") })}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
    }
    return Response.json({ conversation: prior });
  });
  vi.stubGlobal("fetch", fetcher);
  render(<Assistant repoId="123" isPrivate={false} snapshotAt={date} onOpen={() => undefined} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Ask" }).hasAttribute("disabled")).toBe(false));
  fireEvent.change(screen.getByLabelText("Question about this repository"), { target: { value: "Where?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  const regenerate = await screen.findByRole("button", { name: "Regenerate answer" });
  fireEvent.click(regenerate);
  expect(regenerate.hasAttribute("disabled")).toBe(true);
  fireEvent.click(regenerate);
  expect(asks).toBe(2);
  rejectAnswer(new Error("Generation failed."));
  expect((await screen.findByRole("alert")).textContent).toContain("Generation failed.");
  expect(screen.getByText("Old")).toBeTruthy();
});
