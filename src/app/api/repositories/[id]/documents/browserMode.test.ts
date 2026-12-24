import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ legacy: vi.fn(), get: vi.fn(), put: vi.fn(), ask: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.legacy } }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: async () => `42:${"a".repeat(43)}`, workspaceStore: () => ({ get: mocks.get, put: mocks.put }) }));
vi.mock("../ask/route", () => ({ POST: mocks.ask }));
import { POST } from "./route";
afterEach(() => { vi.unstubAllEnvs(); mocks.legacy.mockReset(); mocks.get.mockReset(); mocks.put.mockReset(); mocks.ask.mockReset(); });
it("forwards expected account to nested AI calls and never uses legacy source", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] });
  mocks.ask.mockResolvedValue(Response.json({ answer: { claims: [], uncertainty: "", discardedCitations: 0 } }));
  const response = await POST(new Request("http://localhost/api/repositories/123/documents", { method: "POST", headers: { "X-Lunexa-Owner": "42" }, body: JSON.stringify({ scope: "repository", consent: false }) }), { params: Promise.resolve({ id: "123" }) });
  expect(response.status).toBe(201);
  await response.json();
  expect((mocks.ask.mock.calls[0]?.[0] as Request).headers.get("X-Lunexa-Owner")).toBe("42");
  expect(mocks.legacy).not.toHaveBeenCalled();
});
