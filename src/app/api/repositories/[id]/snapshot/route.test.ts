import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ scope: vi.fn(), get: vi.fn() }));
vi.mock("@/lib/storage/workspaceStorage", () => ({
  workspaceId: mocks.scope,
  workspaceStore: () => ({ get: mocks.get }),
}));
import { GET } from "./route";

const params = { params: Promise.resolve({ id: "123" }) };
const snapshot = {
  id: "123", fullName: "owner/repo", description: null, defaultBranch: "main",
  isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z",
  partial: false, warnings: [], files: [],
};
const request = (owner: string) => new Request("http://localhost/api/repositories/123/snapshot", {
  headers: { "X-Lunexa-Owner": owner },
});
beforeEach(() => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.scope.mockReset().mockResolvedValue(`42:${"a".repeat(43)}`);
  mocks.get.mockReset().mockResolvedValue(snapshot);
});
afterEach(() => vi.unstubAllEnvs());

it("does not export another account's snapshot after an account switch", async () => {
  expect((await GET(request("anonymous"), params)).status).toBe(409);
  expect(mocks.get).not.toHaveBeenCalled();
});
it("exports a snapshot only from the matching workspace", async () => {
  const response = await GET(request("42"), params);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ repository: snapshot });
  expect(response.headers.get("cache-control")).toBe("no-store");
});
