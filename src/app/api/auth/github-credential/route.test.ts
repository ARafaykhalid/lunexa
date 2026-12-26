import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), connect: vi.fn(), token: vi.fn(), disconnect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "a".repeat(43) }) }) }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.user, sessionCookie: "lunexa-session" }));
vi.mock("@/lib/github/sessionToken", () => ({ connectSessionGitHub: mocks.connect, sessionGitHubCredential: mocks.token, disconnectSessionGitHub: mocks.disconnect }));
import { GET, PUT, DELETE } from "./route";
function request(method: string, owner = "42", body?: unknown, origin?: string) {
  return new Request("http://localhost/api/auth/github-credential", { method, headers: { "X-Lunexa-Owner": owner, ...(origin ? { Origin: origin } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
beforeEach(() => { vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); mocks.user.mockReset().mockResolvedValue({ id: "42", login: "alice" }); mocks.connect.mockReset(); mocks.disconnect.mockReset(); mocks.token.mockReset().mockResolvedValue({ token: "synthetic-token", expiresAt: Date.parse("2026-12-19T01:00:00.000Z") }); });
afterEach(() => vi.unstubAllEnvs());
it("requires explicit confirmation and exposes only connection status", async () => {
  expect((await PUT(request("PUT", "42", { token: "synthetic-token" }))).status).toBe(400);
  const response = await PUT(request("PUT", "42", { token: "synthetic-token", consent: true }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ connected: true, storage: "temporary", expiresAt: "2026-12-19T01:00:00.000Z" });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(mocks.connect).toHaveBeenCalledTimes(1);
});
it("rejects account switches and cross-origin requests", async () => {
  expect((await GET(request("GET", "43"))).status).toBe(409);
  expect((await PUT(request("PUT", "42", { token: "synthetic-token", consent: true }, "https://other.example"))).status).toBe(403);
  expect(mocks.connect).not.toHaveBeenCalled();
});
it("disconnects only the current session and remains disabled by default", async () => {
  expect((await DELETE(request("DELETE"))).status).toBe(204);
  expect(mocks.disconnect).toHaveBeenCalledWith("a".repeat(43));
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "");
  expect((await GET(request("GET"))).status).toBe(503);
});
