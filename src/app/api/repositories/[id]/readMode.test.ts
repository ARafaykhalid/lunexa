import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ legacyGet: vi.fn(), scopedGet: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.legacyGet } }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: async () => `42:${"a".repeat(43)}`, workspaceStore: () => ({ get: mocks.scopedGet }) }));
import { GET } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const snapshot = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
afterEach(() => { vi.unstubAllEnvs(); mocks.legacyGet.mockReset(); mocks.scopedGet.mockReset(); });
it("never falls back to legacy repository source after an account switch", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.legacyGet.mockResolvedValue(snapshot);
  mocks.scopedGet.mockResolvedValue(null);
  const changed = await GET(new Request("http://localhost/api/repositories/123", { headers: { "X-Lunexa-Owner": "43" } }), params);
  expect(changed.status).toBe(409);
  const missing = await GET(new Request("http://localhost/api/repositories/123", { headers: { "X-Lunexa-Owner": "42" } }), params);
  expect(missing.status).toBe(404);
  expect(mocks.legacyGet).not.toHaveBeenCalled();
});
it("reads only the current account's transient repository", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.scopedGet.mockResolvedValue(snapshot);
  const response = await GET(new Request("http://localhost/api/repositories/123", { headers: { "X-Lunexa-Owner": "42" } }), params);
  expect(response.status).toBe(200);
  expect((await response.json()).repository.fullName).toBe("owner/repo");
  expect(mocks.legacyGet).not.toHaveBeenCalled();
});
