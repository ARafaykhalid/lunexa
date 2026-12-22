import { describe, expect, it } from "vitest";
import { parseGitHubRepository } from "./parseUrl";

describe("GitHub repository identifiers", () => {
  it.each([
    "owner/repo",
    "owner/repo.git",
    "https://github.com/owner/repo",
    "https://github.com/owner/repo.git/",
    "git@github.com:owner/repo.git",
  ])("accepts %s", (input) => {
    expect(parseGitHubRepository(input)).toEqual({
      owner: "owner",
      repo: "repo",
    });
  });
  it("decodes encoded branch separators", () => {
    expect(
      parseGitHubRepository(
        "https://github.com/owner/repo/tree/feature%2Fui/src",
      ),
    ).toEqual({ owner: "owner", repo: "repo", treePath: "feature/ui/src" });
  });
  it("preserves the tree suffix for later branch resolution", () => {
    expect(
      parseGitHubRepository(
        "https://github.com/owner/repo/tree/feature/branch/src",
      ),
    ).toEqual({ owner: "owner", repo: "repo", treePath: "feature/branch/src" });
  });
  it.each([
    "https://github.com.evil.test/o/r",
    "https://github.com@evil.test/o/r",
    "https://github.com:444/o/r",
    "http://github.com/o/r",
    "o/..",
    "-owner/repo",
    "o/r/issues",
    "o/r?x=1",
    "https://github.com/o/r/tree/../x",
  ])("rejects %s", (input) => {
    expect(parseGitHubRepository(input)).toBeNull();
  });
});
