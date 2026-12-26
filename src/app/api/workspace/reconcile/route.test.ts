import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ scope: vi.fn(), retain: vi.fn() }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: mocks.scope, workspaceStore: () => ({ retainRepositories: mocks.retain }) }));
import { POST } from "./route";
const request = (repositories: unknown, owner = "42") => new Request("http://localhost/api/workspace/reconcile", { method: "POST", headers: { "X-Lunexa-Owner": owner }, body: JSON.stringify({ repositories }) });
beforeEach(() => { vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1"); mocks.scope.mockReset().mockResolvedValue(`42:${"a".repeat(43)}`); mocks.retain.mockReset(); });
afterEach(() => vi.unstubAllEnvs());
it("reconciles only the current account after validating IDs", async () => {
  expect((await POST(request(["123", "456"]))).status).toBe(204);
  expect(mocks.retain).toHaveBeenCalledWith(["123", "456"]);
});
it("does not reconcile for a switched account or an invalid list", async () => {
  expect((await POST(request([], "43"))).status).toBe(409);
  expect((await POST(request(["../bad"]))).status).toBe(400);
  expect((await POST(request(["123", "123"]))).status).toBe(400);
  expect(mocks.retain).not.toHaveBeenCalled();
});
