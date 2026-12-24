import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.get } }));
import { POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const request = (body: object) =>
  new Request("http://localhost:3000/api/repositories/123/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  mocks.get.mockReset();
});
afterEach(() => vi.unstubAllEnvs());
it("returns a clear error when AI is not configured", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const response = await POST(request({ question: "Where is auth?" }), params);
  expect(response.status).toBe(503);
  expect((await response.json()).error.code).toBe("AI_NOT_CONFIGURED");
  expect(mocks.get).not.toHaveBeenCalled();
});
it("refuses to send private source without explicit consent", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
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
    files: [{ path: "secret.ts", size: 10, content: "const secret = 1" }],
  });
  const response = await POST(
    request({ question: "Where is secret?" }),
    params,
  );
  expect(response.status).toBe(403);
  expect((await response.json()).error.code).toBe("CONSENT_REQUIRED");
});
it("does not send old conversation context after the repository changes", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
  const now = new Date().toISOString();
  mocks.get
    .mockResolvedValueOnce({
      id: "123",
      fullName: "owner/repo",
      description: null,
      defaultBranch: "main",
      isPrivate: false,
      language: null,
      importedAt: now,
      partial: false,
      warnings: [],
      files: [],
    })
    .mockResolvedValueOnce({
      id: "12fcfd9b-5140-46d1-9be7-b4b1f0b33333",
      repoId: "123",
      title: "Older",
      createdAt: now,
      updatedAt: now,
      snapshotAt: "2020-01-01T00:00:00.000Z",
      turns: [],
    });
  const response = await POST(
    request({
      question: "What changed?",
      sessionId: "12fcfd9b-5140-46d1-9be7-b4b1f0b33333",
    }),
    params,
  );
  expect(response.status).toBe(409);
  expect((await response.json()).error.code).toBe("STALE_SESSION");
});
it("rejects a file reference that is not in the retained snapshot", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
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
    files: [{ path: "src/index.ts", size: 1, content: "x" }],
  });
  const response = await POST(
    request({ question: "Explain this file", reference: { path: "missing.ts" } }),
    params,
  );
  expect(response.status).toBe(400);
  expect((await response.json()).error.code).toBe("INVALID_REFERENCE");
});
