import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import {
  authorizationUrl,
  exchangeOAuthCode,
  newOAuthAttempt,
  oauthConfiguration,
  validOAuthState,
} from "./oauth";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("uses a random state and an S256 PKCE challenge", () => {
  vi.stubEnv("GITHUB_CLIENT_ID", "client-id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "client-secret");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example");
  const config = oauthConfiguration()!;
  const attempt = newOAuthAttempt();
  expect(validOAuthState(attempt.state, attempt.state)).toBe(true);
  expect(validOAuthState(attempt.state, newOAuthAttempt().state)).toBe(false);
  expect(attempt.challenge).toBe(
    createHash("sha256").update(attempt.verifier).digest("base64url"),
  );
  const url = new URL(
    authorizationUrl(config, attempt.state, attempt.challenge),
  );
  expect(url.origin).toBe("https://github.com");
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  expect(url.searchParams.get("redirect_uri")).toBe(
    "https://app.example/api/github/auth/callback",
  );
});
it("exchanges the code only with GitHub and does not follow redirects", async () => {
  vi.stubEnv("GITHUB_CLIENT_ID", "client-id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "client-secret");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
  const fetcher = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        access_token: "test-token-value",
        token_type: "bearer",
      }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  await exchangeOAuthCode(oauthConfiguration()!, "test-code", "test-verifier");
  expect(fetcher.mock.calls[0]?.[0]).toBe(
    "https://github.com/login/oauth/access_token",
  );
  expect(fetcher.mock.calls[0]?.[1].redirect).toBe("manual");
});
it("does not permit an insecure non-loopback callback", () => {
  vi.stubEnv("GITHUB_CLIENT_ID", "client-id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "client-secret");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://example.com");
  expect(oauthConfiguration()).toBeNull();
});
