import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  find: vi.fn(),
  sort: vi.fn(),
  limit: vi.fn(),
  array: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session" }) }),
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: mocks.session,
  sessionCookie: "lunexa-session",
}));
vi.mock("@/lib/mongo/client", () => ({
  mongoDatabase: async () => ({
    collection: () => ({
      updateOne: mocks.update,
      deleteOne: mocks.remove,
      find: mocks.find,
    }),
  }),
}));
import { DELETE, GET, POST } from "./route";
const request = (method: string, repository: string) =>
  new Request("http://localhost:3000/api/recent", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repository }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ id: "42", login: "user" });
  mocks.find.mockReturnValue({ sort: mocks.sort });
  mocks.sort.mockReturnValue({ limit: mocks.limit });
  mocks.limit.mockReturnValue({ toArray: mocks.array });
  mocks.array.mockResolvedValue([]);
});
it("reads only the signed-in user's recent links", async () => {
  expect((await GET(new Request("http://localhost:3000/api/recent"))).status).toBe(200);
  expect(mocks.find).toHaveBeenCalledWith({ userId: "42" }, expect.any(Object));
});
it("saves only a canonical GitHub link under the signed-in account", async () => {
  expect(
    (await POST(request("POST", "https://github.com/Owner/Repo/tree/main")))
      .status,
  ).toBe(204);
  expect(mocks.update).toHaveBeenCalledWith(
    { _id: "42:owner/repo" },
    {
      $set: expect.objectContaining({
        userId: "42",
        url: "https://github.com/Owner/Repo",
      }),
    },
    { upsert: true },
  );
  expect((await DELETE(request("DELETE", "owner/repo"))).status).toBe(204);
  expect(mocks.remove).toHaveBeenCalledWith({
    _id: "42:owner/repo",
    userId: "42",
  });
});
it("rejects anonymous access and non-GitHub links", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await GET(new Request("http://localhost:3000/api/recent"))).status).toBe(401);
  expect(
    (await POST(request("POST", "https://other.example/owner/repo"))).status,
  ).toBe(400);
  expect(mocks.update).not.toHaveBeenCalled();
});
it("rejects a recent-links request after an account switch in browser mode", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  try {
    expect((await GET(new Request("http://localhost:3000/api/recent", { headers: { "X-Lunexa-Owner": "43" } }))).status).toBe(409);
    const wrong = new Request("http://localhost:3000/api/recent", { method: "POST", headers: { "X-Lunexa-Owner": "43" }, body: JSON.stringify({ repository: "owner/repo" }) });
    expect((await POST(wrong)).status).toBe(409);
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});
it("fails closed for browser requests when browser mode is unavailable", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "");
  try {
    const req = new Request("http://localhost:3000/api/recent", { headers: { "X-Lunexa-Owner": "42" } });
    expect((await GET(req)).status).toBe(503);
    expect(mocks.find).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});
it("rejects oversized bodies before mutating recent links", async () => {
  expect((await POST(request("POST", "x".repeat(9000)))).status).toBe(400);
  expect((await DELETE(request("DELETE", "x".repeat(9000)))).status).toBe(400);
  expect(mocks.update).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
});
