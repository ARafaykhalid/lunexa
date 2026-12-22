import { expect, it, vi } from "vitest";
import { resolveCommit } from "./commit";
it("resolves an encoded branch to a validated GitHub commit", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      new Response(JSON.stringify({ sha: "a".repeat(40) }), { status: 200 }),
    );
  expect(await resolveCommit("owner", "repo", "feature/ui", { fetcher })).toBe(
    "a".repeat(40),
  );
  expect(fetcher.mock.calls[0]?.[0]).toBe(
    "https://api.github.com/repos/owner/repo/commits/feature%2Fui",
  );
  expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe("manual");
});
it("rejects invalid commit identifiers", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      new Response(JSON.stringify({ sha: "bad" }), { status: 200 }),
    );
  await expect(
    resolveCommit("owner", "repo", "main", { fetcher }),
  ).rejects.toMatchObject({ code: "GITHUB_ERROR" });
});
