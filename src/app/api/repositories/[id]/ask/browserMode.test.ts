import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ legacy: vi.fn(), scoped: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.legacy } }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: async () => `42:${"a".repeat(43)}`, workspaceStore: () => ({ get: mocks.scoped }) }));
import { POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const request = (owner: string) => new Request("http://localhost/api/repositories/123/ask", { method: "POST", headers: { "Content-Type": "application/json", "X-Lunexa-Owner": owner }, body: JSON.stringify({ question: "Explain" }) });
afterEach(() => { vi.unstubAllEnvs(); mocks.legacy.mockReset(); mocks.scoped.mockReset(); });
it("rejects an account switch before reading source", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  const response = await POST(request("43"), params);
  expect(response.status).toBe(409);
  expect(mocks.scoped).not.toHaveBeenCalled();
  expect(mocks.legacy).not.toHaveBeenCalled();
});
it("requires consent before sending a scoped private snapshot", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
  mocks.scoped.mockResolvedValue({ id: "123", fullName: "owner/private", description: null, defaultBranch: "main", isPrivate: true, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] });
  const response = await POST(request("42"), params);
  expect(response.status).toBe(403);
  expect((await response.json()).error.code).toBe("CONSENT_REQUIRED");
  expect(mocks.legacy).not.toHaveBeenCalled();
});
