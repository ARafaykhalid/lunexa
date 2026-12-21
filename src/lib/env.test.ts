import { afterEach, describe, expect, it, vi } from "vitest";
import { getEnv } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("getEnv", () => {
  it("is empty, not an error, when nothing is configured", () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("GITHUB_TOKEN", "");
    vi.stubEnv("GITHUB_CLIENT_ID", "");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    const env = getEnv();
    expect(env.geminiKey).toBeUndefined();
    expect(env.githubToken).toBeUndefined();
    expect(env.githubOAuth).toBeUndefined();
    expect(env.appUrl).toBe("http://localhost:3000");
    expect(env.geminiModel).toBe("gemini-3.5-flash-lite");
  });

  it("reads every value and trims it", () => {
    vi.stubEnv("GEMINI_API_KEY", " key ");
    vi.stubEnv("GEMINI_MODEL", " gemini-2.5-pro ");
    vi.stubEnv("GITHUB_TOKEN", "tok");
    vi.stubEnv("GITHUB_CLIENT_ID", "id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "secret");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://lens.example");
    expect(getEnv()).toEqual({
      geminiKey: "key",
      geminiModel: "gemini-2.5-pro",
      githubToken: "tok",
      githubOAuth: { clientId: "id", clientSecret: "secret" },
      appUrl: "https://lens.example",
    });
  });

  it("needs both OAuth values to report OAuth", () => {
    vi.stubEnv("GITHUB_CLIENT_ID", "id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "");
    expect(getEnv().githubOAuth).toBeUndefined();
  });

  it("treats a blank variable as unset without discarding the others", () => {
    vi.stubEnv("GEMINI_MODEL", "   ");
    vi.stubEnv("GEMINI_API_KEY", "key");
    const env = getEnv();
    expect(env.geminiKey).toBe("key");
    expect(env.geminiModel).toBe("gemini-3.5-flash-lite");
  });
});
