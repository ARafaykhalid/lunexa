import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), remove: vi.fn(), disconnect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "a".repeat(43) }) }) }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.get, deleteSession: mocks.remove, sessionCookie: "lunexa-session" }));
vi.mock("@/lib/github/sessionToken", () => ({ disconnectSessionGitHub: mocks.disconnect }));
vi.mock("@/lib/github/oauth", () => ({ oauthConfiguration: () => null }));
import { DELETE, GET } from "./route";
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
it("does not sign out a different account in browser mode", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.get.mockResolvedValue({ id: "42", login: "alice" });
  const request = new Request("http://localhost/api/auth/session", { method: "DELETE", headers: { "X-Lunexa-Owner": "43" } });
  expect((await DELETE(request)).status).toBe(409);
  expect(mocks.disconnect).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
});
it("does not sign out through a browser request when browser mode is unavailable", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "");
  const request = new Request("http://localhost/api/auth/session", { method: "DELETE", headers: { "X-Lunexa-Owner": "42" } });
  expect((await DELETE(request)).status).toBe(503);
  expect(mocks.remove).not.toHaveBeenCalled();
});
it("does not reveal a switched account to a browser tab with an expected owner", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.get.mockResolvedValue({ id: "42", login: "alice" });
  expect((await GET(new Request("http://localhost/api/auth/session", { headers: { "X-Lunexa-Owner": "43" } }))).status).toBe(409);
  const response = await GET(new Request("http://localhost/api/auth/session", { headers: { "X-Lunexa-Owner": "42" } }));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  mocks.get.mockResolvedValue(null);
  expect((await GET(new Request("http://localhost/api/auth/session", { headers: { "X-Lunexa-Owner": "anonymous" } }))).status).toBe(200);
});
it("rejects session reads and mutations in unconfigured production without an owner header", async () => {
  vi.stubEnv("NODE_ENV", "production");
  mocks.get.mockResolvedValue({ id: "42", login: "alice" });
  for (const browser of ["", "1"]) for (const single of ["", "1"]) for (const account of ["", "1"]) {
    if (browser && single && account) continue;
    vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", browser);
    vi.stubEnv("LUNEXA_SINGLE_INSTANCE", single);
    vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", account);
    const getResponse = await GET(new Request("http://localhost/api/auth/session"));
    expect(getResponse.status).toBe(503);
    expect(await getResponse.text()).not.toContain("alice");
    expect((await DELETE(new Request("http://localhost/api/auth/session", { method: "DELETE" }))).status).toBe(503);
  }
  expect(mocks.get).not.toHaveBeenCalled();
  expect(mocks.disconnect).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
});
it("permits session operations with complete production configuration and the correct owner", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1");
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.get.mockResolvedValue({ id: "42", login: "alice" });
  const headers = { "X-Lunexa-Owner": "42" };
  expect((await GET(new Request("http://localhost/api/auth/session", { headers }))).status).toBe(200);
  expect((await DELETE(new Request("http://localhost/api/auth/session", { method: "DELETE", headers }))).status).toBe(204);
  expect(mocks.disconnect).toHaveBeenCalledOnce();
  expect(mocks.remove).toHaveBeenCalledOnce();
});
