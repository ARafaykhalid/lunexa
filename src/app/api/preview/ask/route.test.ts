import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ repository: vi.fn(), generate: vi.fn() }));
vi.mock("@/lib/preview/publicRepository", () => ({ publicPreviewRepository: mocks.repository }));
vi.mock("@google/genai", () => ({ GoogleGenAI: class { models = { generateContent: mocks.generate }; } }));
import { POST } from "./route";
const req = (body: unknown, headers: Record<string, string> = {}) => new Request("http://localhost/api/preview/ask", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
it("rejects production requests when workspace settings are incomplete, before source or model access", async () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  expect((await POST(req({ question: "What is this?" }))).status).toBe(503);
  expect(mocks.repository).not.toHaveBeenCalled(); expect(mocks.generate).not.toHaveBeenCalled();
});
it("requires configuration and rejects arbitrary repository fields", async () => {
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", ""); vi.stubEnv("GEMINI_API_KEY", "");
  expect((await POST(req({ question: "What is this?", url: "https://example.com" }))).status).toBe(400);
  expect((await POST(req({ question: "What is this?" }))).status).toBe(503);
  expect(mocks.repository).not.toHaveBeenCalled();
});
it("uses the public snapshot and returns only source-validated claims", async () => {
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", ""); vi.stubEnv("GEMINI_API_KEY", "synthetic-key");
  mocks.repository.mockResolvedValue({ name: "sindresorhus/escape-string-regexp", files: [{ path: "index.js", content: "export function escape(value) { return value; }", size: 45 }], partial: false });
  mocks.generate.mockResolvedValue({ text: JSON.stringify({ claims: [{ text: "Supported", citations: [{ path: "index.js", startLine: 1, endLine: 1 }] }, { text: "Invented", citations: [{ path: "other.js", startLine: 1, endLine: 1 }] }], uncertainty: "" }) });
  const response = await POST(req({ question: "escape" }));
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.answer.claims).toHaveLength(1);
  expect(body.answer.claims[0].text).toBe("Supported");
  expect(body.answer.discardedCitations).toBe(1);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
it("limits repeated preview questions per trusted client address", async () => {
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", ""); vi.stubEnv("GEMINI_API_KEY", "synthetic-key"); vi.stubEnv("LUNEXA_TRUST_PROXY", "1");
  mocks.repository.mockResolvedValue({ name: "sindresorhus/escape-string-regexp", files: [{ path: "index.js", content: "export function escape(value) { return value; }", size: 45 }], partial: false });
  mocks.generate.mockResolvedValue({ text: JSON.stringify({ claims: [], uncertainty: "" }) });
  for (let i = 0; i < 5; i++) expect((await POST(req({ question: "escape" }, { "X-Forwarded-For": "192.0.2.55" }))).status).toBe(200);
  const denied = await POST(req({ question: "escape" }, { "X-Forwarded-For": "192.0.2.55" }));
  expect(denied.status).toBe(429);
  expect(denied.headers.get("retry-after")).toBe("60");
  expect(mocks.generate).toHaveBeenCalledTimes(5);
});
