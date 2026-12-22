import { expect, it, vi } from "vitest";
import { fetchGitHubBranches, resolveTreeReference } from "./branches";
it("chooses the longest matching branch before the path", () => {
  expect(
    resolveTreeReference("feature/ui/src/file.ts", [
      "feature",
      "feature/ui",
      "main",
    ]),
  ).toEqual({ branch: "feature/ui", path: "src/file.ts" });
  expect(resolveTreeReference("missing/src", ["main"])).toBeNull();
  expect(resolveTreeReference("feature/ui/src", ["feature"], true)).toBeNull();
  expect(resolveTreeReference("main", ["main"], true)).toEqual({
    branch: "main",
    path: "",
  });
});
it("follows only bounded GitHub API pages", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(JSON.stringify([{ name: "main" }]), {
        headers: {
          link: '<https://api.github.com/example?page=2>; rel="next"',
        },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify([{ name: "feature/ui" }])),
    );
  const result = await fetchGitHubBranches("owner", "repo", {
    fetcher,
    maxPages: 2,
  });
  expect(result).toEqual({ branches: ["main", "feature/ui"], partial: false });
  expect(fetcher.mock.calls[1]?.[0]).toBe(
    "https://api.github.com/repos/owner/repo/branches?per_page=100&page=2",
  );
});
