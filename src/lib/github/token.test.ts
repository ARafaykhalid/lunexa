import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/lib/storage", () => ({
  storage: {
    get: mocks.get,
    put: mocks.put,
    delete: mocks.delete,
    persistenceAvailable: true,
  },
}));
import {
  deleteGitHubToken,
  getGitHubToken,
  saveGitHubToken,
  tokenStatus,
} from "./token";

beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.delete.mockReset();
  vi.stubEnv("GITHUB_TOKEN", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("exposes only a masked hint for a stored token", async () => {
  mocks.get.mockResolvedValue({
    token: "ghp-example-secret-abcd",
    scopes: ["repo"],
  });
  expect(await getGitHubToken()).toBe("ghp-example-secret-abcd");
  const status = await tokenStatus();
  expect(status).toMatchObject({
    configured: true,
    hint: "…abcd",
    source: "saved",
  });
  expect(JSON.stringify(status)).not.toContain("ghp-example-secret");
});
it("verifies against GitHub before saving and does not follow redirects", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    new Response("{}", {
      status: 200,
      headers: { "x-oauth-scopes": "repo, read:user" },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await saveGitHubToken("ghp-example-secret")).toEqual({ ok: true });
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.github.com/user");
  expect(fetcher.mock.calls[0]?.[1].redirect).toBe("manual");
  expect(mocks.put).toHaveBeenCalledWith("auth", "github", {
    token: "ghp-example-secret",
    scopes: ["repo", "read:user"],
  });
});
it("never saves a rejected token", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("", { status: 401 })),
  );
  expect(await saveGitHubToken("bad-token")).toMatchObject({ ok: false });
  expect(mocks.put).not.toHaveBeenCalled();
});

it("does not restore a token deleted while its refresh is in flight", async () => {
  vi.stubEnv("GITHUB_CLIENT_ID", "client-id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "client-secret");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
  mocks.get.mockResolvedValue({
    token: "expired-token",
    scopes: [],
    refreshToken: "refresh-token",
    expiresAt: Date.now() - 1000,
  });
  let finish: ((response: Response) => void) | undefined;
  const fetcher = vi.fn().mockImplementation(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const refreshing = getGitHubToken();
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalled());
  await deleteGitHubToken();
  finish?.(
    new Response(
      JSON.stringify({
        access_token: "refreshed-token",
        token_type: "bearer",
        expires_in: 3600,
      }),
      { status: 200 },
    ),
  );
  expect(await refreshing).toBeUndefined();
  expect(mocks.put).not.toHaveBeenCalled();
});
