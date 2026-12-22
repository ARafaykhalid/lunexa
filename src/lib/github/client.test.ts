import { describe, expect, it, vi } from "vitest";
import { getGitHubMetadata, GitHubError } from "./client";

const example = {
  id: 123,
  name: "repo",
  full_name: "owner/repo",
  description: null,
  default_branch: "main",
  private: false,
  html_url: "https://github.com/owner/repo",
  language: "TypeScript",
};

describe("GitHub client", () => {
  it("requests metadata from the fixed GitHub API host", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify(example), { status: 200 }),
      );
    expect(await getGitHubMetadata("owner/repo", { fetcher })).toEqual(example);
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      "https://api.github.com/repos/owner/repo",
    );
    expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe("manual");
  });
  it("does not request invalid input", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      getGitHubMetadata("https://bad.example/o/r", { fetcher }),
    ).rejects.toMatchObject({ code: "INVALID_URL" });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("maps rate limits and hides upstream details", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("secret upstream detail", {
        status: 403,
        headers: { "x-ratelimit-remaining": "0" },
      }),
    );
    await expect(
      getGitHubMetadata("owner/repo", { fetcher }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
  });
  it("rejects malformed responses", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("{}", { status: 200 }));
    await expect(
      getGitHubMetadata("owner/repo", { fetcher }),
    ).rejects.toBeInstanceOf(GitHubError);
  });
});
