import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  values: new Map<string, string>(),
  exchange: vi.fn(),
  save: vi.fn(),
  createSession: vi.fn(),
  cleared: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      mocks.values.has(name) ? { value: mocks.values.get(name) } : undefined,
  }),
}));
vi.mock("next/server", () => ({
  NextResponse: {
    redirect: (url: URL) => ({
      location: url.toString(),
      cookies: { set: mocks.cleared },
    }),
  },
}));
vi.mock("@/lib/github/oauth", async (load) => ({
  ...(await load<typeof import("@/lib/github/oauth")>()),
  oauthConfiguration: () => ({
    clientId: "id",
    clientSecret: "secret",
    redirectUri: "http://localhost:3000/api/github/auth/callback",
    origin: "http://localhost:3000",
    secure: false,
  }),
  exchangeOAuthCode: mocks.exchange,
}));
vi.mock("@/lib/github/token", () => ({ saveGitHubToken: mocks.save }));
vi.mock("@/lib/auth/session", () => ({
  createSession: mocks.createSession,
  sessionCookie: "lunexa-session",
}));
import { GET } from "./route";
const state = "a".repeat(43);
const verifier = "b".repeat(43);
beforeEach(() => {
  mocks.values.clear();
  mocks.values.set("repolens-oauth-state", state);
  mocks.values.set("repolens-oauth-verifier", verifier);
  mocks.exchange.mockReset();
  mocks.save.mockReset();
  mocks.createSession.mockReset();
  mocks.cleared.mockReset();
});
it("rejects a state mismatch before exchanging any code", async () => {
  const response = await GET(
    new Request(
      `http://localhost:3000/api/github/auth/callback?code=test&state=${"c".repeat(43)}`,
    ),
  );
  expect((response as unknown as { location: string }).location).toContain(
    "github=failed",
  );
  expect(mocks.exchange).not.toHaveBeenCalled();
  expect(mocks.cleared).toHaveBeenCalledTimes(3);
});
it("exchanges a valid code and stores the resulting token on the server", async () => {
  mocks.exchange.mockResolvedValue({
    access_token: "test-token",
    token_type: "bearer",
  });
  mocks.save.mockResolvedValue({ ok: true });
  const response = await GET(
    new Request(
      `http://localhost:3000/api/github/auth/callback?code=test&state=${state}`,
    ),
  );
  expect((response as unknown as { location: string }).location).toContain(
    "github=connected",
  );
  expect(mocks.exchange).toHaveBeenCalledWith(
    expect.objectContaining({ clientId: "id" }),
    "test",
    verifier,
    expect.any(AbortSignal),
  );
  expect(mocks.save).toHaveBeenCalledWith(
    "test-token",
    expect.objectContaining({ token_type: "bearer" }),
  );
  expect(mocks.cleared).toHaveBeenCalledTimes(3);
});
it("does not exchange a legacy shared-token OAuth callback in browser mode", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1");
  try {
    const response = await GET(new Request(`http://localhost:3000/api/github/auth/callback?code=test&state=${state}`));
    expect((response as unknown as { location: string }).location).toContain("github=failed");
    expect(mocks.exchange).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});
it("does not exchange a legacy shared-token OAuth callback in production", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  try {
    const response = await GET(new Request(`http://localhost:3000/api/github/auth/callback?code=test&state=${state}`));
    expect((response as unknown as { location: string }).location).toContain("github=failed");
    expect(mocks.exchange).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});
it("signs in the verified GitHub user without saving the OAuth access token", async () => {
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.values.set("lunexa-auth-mode", "signin");
  mocks.exchange.mockResolvedValue({
    access_token: "test-token",
    token_type: "bearer",
  });
  mocks.createSession.mockResolvedValue("session-token");
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify({ id: 42, login: "person" })),
    );
  try {
    const response = await GET(
      new Request(
        `http://localhost:3000/api/github/auth/callback?code=test&state=${state}`,
      ),
    );
    expect((response as unknown as { location: string }).location).toContain(
      "signin=connected",
    );
    expect(mocks.createSession).toHaveBeenCalledWith({
      id: "42",
      login: "person",
    });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.cleared).toHaveBeenCalledWith(
      "lunexa-session",
      "session-token",
      expect.objectContaining({ httpOnly: true }),
    );
  } finally {
    fetchMock.mockRestore();
    vi.unstubAllEnvs();
  }
});
