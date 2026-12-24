import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), generateStream: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.get } }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContentStream: mocks.generateStream };
  },
}));
import { POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const request = (body: object) =>
  new Request("http://localhost:3000/api/repositories/123/ask", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  mocks.get.mockReset();
  mocks.generateStream.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
});
afterEach(() => vi.unstubAllEnvs());
it("streams progress but only displays claims after citation validation", async () => {
  mocks.get.mockResolvedValue({
    id: "123",
    fullName: "owner/repo",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: null,
    importedAt: new Date().toISOString(),
    partial: false,
    warnings: [],
    files: [
      { path: "src/login.ts", size: 20, content: "export function login() {}" },
    ],
  });
  const raw = JSON.stringify({
    claims: [
      {
        text: "A supported claim",
        citations: [{ path: "src/login.ts", startLine: 1, endLine: 1 }],
      },
      {
        text: "An unsupported claim",
        citations: [{ path: "invented.ts", startLine: 1, endLine: 1 }],
      },
    ],
    uncertainty: "",
  });
  mocks.generateStream.mockImplementation(async () =>
    (async function* () {
      yield { text: raw.slice(0, 30) };
      yield { text: raw.slice(30) };
    })(),
  );
  const response = await POST(request({ question: "login" }), params);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const events = await response.text();
  expect(events).toContain("event: progress");
  expect(events).toContain("event: answer");
  expect(events).toContain("event: claim");
  expect(events).toContain("A supported claim");
  expect(events).not.toContain("An unsupported claim");
  expect(events).not.toContain("invented.ts");
});
it("emits a verified claim before the model finishes streaming", async () => {
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: new Date().toISOString(), partial: false, warnings: [], files: [{ path: "src/login.ts", size: 20, content: "export function login() {}" }] });
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => { finish = resolve; });
  mocks.generateStream.mockImplementation(async () => (async function* () {
    yield { text: '{"claims":[{"text":"Verified claim","citations":[{"path":"src/login.ts","startLine":1,"endLine":1}]},' };
    await gate;
    yield { text: '{"text":"Invented claim","citations":[{"path":"invented.ts","startLine":1,"endLine":1}]}],"uncertainty":""}' };
  })());
  const response = await POST(request({ question: "login" }), params);
  const reader = response.body!.getReader();
  let received = "";
  while (!received.includes("event: claim")) {
    const part = await reader.read();
    if (part.done) throw new Error("Stream ended before a claim was emitted");
    received += new TextDecoder().decode(part.value);
  }
  expect(received).toContain("Verified claim");
  expect(received).not.toContain("Invented claim");
  finish();
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    received += new TextDecoder().decode(part.value);
  }
  expect(received).toContain("event: answer");
  expect(received).not.toContain("Invented claim");
});
it("sends a safe error event before any model call when private consent is missing", async () => {
  mocks.get.mockResolvedValue({
    id: "123",
    fullName: "owner/private",
    description: null,
    defaultBranch: "main",
    isPrivate: true,
    language: null,
    importedAt: new Date().toISOString(),
    partial: false,
    warnings: [],
    files: [],
  });
  const response = await POST(request({ question: "login" }), params);
  expect(await response.text()).toContain("CONSENT_REQUIRED");
  expect(mocks.generateStream).not.toHaveBeenCalled();
});
it("does not finish stream cancellation until background model work settles", async () => {
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: new Date().toISOString(), partial: false, warnings: [], files: [{ path: "src/login.ts", size: 20, content: "export function login() {}" }] });
  let finish!: (value: AsyncGenerator<{ text: string }>) => void;
  mocks.generateStream.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const response = await POST(request({ question: "login" }), params);
  await vi.waitFor(() => expect(mocks.generateStream).toHaveBeenCalled());
  let cancelled = false;
  const pending = response.body!.cancel().then(() => { cancelled = true; });
  await Promise.resolve();
  expect(cancelled).toBe(false);
  finish((async function* () { yield { text: "" }; })());
  await pending;
  expect(cancelled).toBe(true);
});
