import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: async () => `42:${"z".repeat(43)}` }));
import { GET, POST, DELETE } from "./route";
const request = (owner: string, token?: string) => new Request("http://localhost/api/workspace/lease", { headers: { "X-Lunexa-Owner": owner, ...(token ? { "X-Lunexa-Restore": token } : {}) } });
afterEach(() => vi.unstubAllEnvs());
it("verifies a lease only for its authenticated account and rejects expired or foreign tokens", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  const created = await POST(request("42"));
  const { token } = await created.json();
  expect((await GET(request("43", token))).status).toBe(409);
  expect((await GET(request("42"))).status).toBe(409);
  expect((await GET(request("42", "invalid"))).status).toBe(409);
  expect((await GET(request("42", token))).status).toBe(204);
  expect((await DELETE(request("42", token))).status).toBe(204);
  expect((await GET(request("42", token))).status).toBe(409);
});
