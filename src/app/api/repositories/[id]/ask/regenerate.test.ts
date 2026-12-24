import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), answer: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.get, put: mocks.put } }));
vi.mock("@/lib/gemini/answer", () => ({ answerQuestion: mocks.answer, streamedClaims: vi.fn() }));
import { POST } from "./route";

const date = "2026-01-01T00:00:00.000Z";
const sessionId = "12fcfd9b-5140-46d1-9be7-b4b1f0b33333";
const turnId = "12fcfd9b-5140-46d1-9be7-b4b1f0b33334";
const oldAnswer = { claims: [{ text: "Old answer", citations: [{ path: "src/a.ts", startLine: 1, endLine: 1 }] }], uncertainty: "", discardedCitations: 0 };
const newAnswer = { ...oldAnswer, claims: [{ ...oldAnswer.claims[0], text: "New answer" }] };
const repository = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: date, partial: false, warnings: [], files: [{ path: "src/a.ts", size: 1, content: "x" }] };
const turn = { question: "Explain this", answer: oldAnswer, turnId, turnVersion: 1, reference: { path: "src/a.ts", line: 1 } };
const conversation = { id: sessionId, repoId: "123", title: "Test", createdAt: date, updatedAt: date, snapshotAt: date, turns: [{ question: "Earlier", answer: oldAnswer }, turn] };
const params = { params: Promise.resolve({ id: "123" }) };
const regenerate = { operation: "regenerate", sessionId, expectedLastTurnId: turnId, expectedLastTurnVersion: 1 };
function request(body: object) { return new Request("http://localhost:3000/api/repositories/123/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-only");
  mocks.get.mockReset().mockImplementation(async (collection: string) => collection === "repos" ? repository : conversation);
  mocks.put.mockReset().mockResolvedValue(undefined);
  mocks.answer.mockReset().mockResolvedValue(newAnswer);
});
afterEach(() => vi.unstubAllEnvs());

it("replaces only the expected latest answer using stored question and reference", async () => {
  const response = await POST(request(regenerate), params);
  expect(response.status).toBe(200);
  expect(mocks.answer.mock.calls[0]?.[1]).toBe("Explain this");
  expect(mocks.answer.mock.calls[0]?.[4]).toEqual([{ question: "Earlier", answer: "Old answer" }]);
  expect(mocks.answer.mock.calls[0]?.[5]).toEqual(turn.reference);
  const saved = mocks.put.mock.calls[0]?.[2];
  expect(saved.turns).toEqual([conversation.turns[0], { ...turn, answer: newAnswer, turnVersion: 2 }]);
});
it("rejects stale duplicates and legacy turns without generating", async () => {
  mocks.get.mockImplementation(async (collection: string) => collection === "repos" ? repository : { ...conversation, turns: [{ ...turn, turnVersion: 2 }] });
  expect((await POST(request(regenerate), params)).status).toBe(409);
  mocks.get.mockImplementation(async (collection: string) => collection === "repos" ? repository : { ...conversation, turns: [{ question: turn.question, answer: oldAnswer }] });
  expect((await POST(request(regenerate), params)).status).toBe(409);
  expect(mocks.answer).not.toHaveBeenCalled();
  expect(mocks.put).not.toHaveBeenCalled();
});
it("rejects client-provided context and preserves the existing turn on failure", async () => {
  expect((await POST(request({ ...regenerate, question: "override" }), params)).status).toBe(400);
  mocks.answer.mockRejectedValue(new Error("AI_INVALID_RESPONSE"));
  expect((await POST(request(regenerate), params)).status).toBe(502);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("records metadata on newly appended turns", async () => {
  const response = await POST(request({ sessionId, question: "New", reference: { path: "src/a.ts", line: 1 } }), params);
  expect(response.status).toBe(200);
  expect(mocks.put.mock.calls[0]?.[2].turns.at(-1)).toEqual(expect.objectContaining({ question: "New", turnId: expect.any(String), turnVersion: 1, reference: { path: "src/a.ts", line: 1 } }));
});
it("serializes concurrent regeneration and refuses a changed repository snapshot", async () => {
  let finish!: (value: typeof newAnswer) => void;
  mocks.answer.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const pending = POST(request(regenerate), params);
  await vi.waitFor(() => expect(mocks.answer).toHaveBeenCalledOnce());
  const duplicate = await POST(request(regenerate), params);
  expect(duplicate.status).toBe(409);
  expect((await duplicate.json()).error.code).toBe("BUSY");
  finish(newAnswer);
  expect((await pending).status).toBe(200);
  mocks.put.mockClear();
  mocks.get.mockImplementation(async (collection: string) => collection === "repos" ? { ...repository, importedAt: "2026-02-01T00:00:00.000Z" } : conversation);
  const stale = await POST(request(regenerate), params);
  expect(stale.status).toBe(409);
  expect((await stale.json()).error.code).toBe("STALE_SESSION");
  expect(mocks.put).not.toHaveBeenCalled();
});
it("does not replace the answer when a regeneration is cancelled", async () => {
  let finish!: (value: typeof newAnswer) => void;
  mocks.answer.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const controller = new AbortController();
  const input = new Request("http://localhost:3000/api/repositories/123/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(regenerate), signal: controller.signal });
  const pending = POST(input, params);
  await vi.waitFor(() => expect(mocks.answer).toHaveBeenCalledOnce());
  controller.abort();
  finish(newAnswer);
  await pending;
  expect(mocks.put).not.toHaveBeenCalled();
});
