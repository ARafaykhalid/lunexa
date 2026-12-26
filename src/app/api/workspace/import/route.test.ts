import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ scope: vi.fn(), credential: vi.fn(), start: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "a".repeat(43) }) }) }));
vi.mock("@/lib/auth/session", () => ({ sessionCookie: "lunexa-session" }));
vi.mock("@/lib/github/sessionToken", () => ({ sessionGitHubCredential: mocks.credential }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: mocks.scope }));
vi.mock("@/lib/indexing/workspaceJobs", () => ({ startWorkspaceImport: mocks.start }));
import { POST } from "./route";
const request = (body: unknown, owner = "42") => new Request("http://localhost/api/workspace/import", { method: "POST", headers: { "X-Lunexa-Owner": owner }, body: JSON.stringify(body) });
beforeEach(() => { vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); mocks.scope.mockReset().mockResolvedValue(`42:${"a".repeat(43)}`); mocks.credential.mockReset(); mocks.start.mockReset().mockReturnValue({ status: "running" }); });
afterEach(() => vi.unstubAllEnvs());
it("does not use a credential for public imports", async () => {
  expect((await POST(request({ repository: "owner/repo" }))).status).toBe(202);
  expect(mocks.credential).not.toHaveBeenCalled();
  expect(mocks.start.mock.calls[0]?.[3]).toBeUndefined();
});
it("requires an explicit private access request and matching session credential", async () => {
  expect((await POST(request({ repository: "owner/repo", privateAccess: true }))).status).toBe(401);
  const credential = { token: "synthetic-token", signal: new AbortController().signal };
  mocks.credential.mockResolvedValue(credential);
  expect((await POST(request({ repository: "owner/repo", privateAccess: true }))).status).toBe(202);
  expect(mocks.start.mock.calls[0]?.[3]).toEqual(expect.objectContaining({ ...credential, authorize: expect.any(Function) }));
  expect((await POST(request({ repository: "owner/repo", privateAccess: true }, "43"))).status).toBe(409);
});
