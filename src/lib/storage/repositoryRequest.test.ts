import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ legacy: { name: "legacy" }, scoped: { name: "scoped" }, scope: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: mocks.legacy }));
vi.mock("./workspaceStorage", () => ({ workspaceStore: () => mocks.scoped, workspaceId: mocks.scope }));
import { withRepositoryRead } from "./repositoryRequest";
afterEach(() => { vi.unstubAllEnvs(); mocks.scope.mockReset(); });
const request = (owner?: string) => new Request("http://localhost", { headers: owner ? { "X-Lunexa-Owner": owner } : {} });
it("uses legacy storage only when browser mode is disabled", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  const action = vi.fn(async (store) => Response.json(store));
  expect(await (await withRepositoryRead(request(), action)).json()).toEqual(mocks.legacy);
  expect((await withRepositoryRead(request("42"), action)).status).toBe(503);
  expect(action).toHaveBeenCalledTimes(1);
});
it("never falls back to legacy storage when browser mode is enabled", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.scope.mockResolvedValue(`42:${"a".repeat(43)}`);
  const action = vi.fn(async (store) => Response.json(store));
  expect((await withRepositoryRead(request(), action)).status).toBe(409);
  expect((await withRepositoryRead(request("43"), action)).status).toBe(409);
  const response = await withRepositoryRead(request("42"), action);
  expect(await response.json()).toEqual(mocks.scoped);
  expect(action).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledWith(mocks.scoped, `42:${"a".repeat(43)}`);
});
it("does not fall back to legacy data when browser mode lacks a single-instance assertion", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "");
  const action = vi.fn(async () => new Response());
  expect((await withRepositoryRead(request("42"), action)).status).toBe(503);
  expect(action).not.toHaveBeenCalled();
});
it("never reaches legacy repository storage in production when browser mode is disabled", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  const action = vi.fn(async () => new Response());
  expect((await withRepositoryRead(request(), action)).status).toBe(503);
  expect(action).not.toHaveBeenCalled();
});
it("refuses browser data access when the account flag is missing", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1");
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "");
  const action = vi.fn(async () => new Response());
  expect((await withRepositoryRead(request("42"), action)).status).toBe(503);
  expect(action).not.toHaveBeenCalled();
});
