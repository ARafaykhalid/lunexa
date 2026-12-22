import { expect, it, vi } from "vitest";
import { rankWithEmbeddings } from "./embeddings";
const files = [{ path: "src/one.ts", content: "first source" }, { path: "src/two.ts", content: "second source" }];
it("ranks source chunks by embedding similarity without persisting vectors", async () => {
  const embed = vi.fn().mockResolvedValueOnce([[1, 0]]).mockResolvedValueOnce([[0, 1], [1, 0]]);
  const result = await rankWithEmbeddings({ files, query: "example", enabled: true, isPrivate: false, privateConsent: false, embed });
  expect(result.map((item) => item.path)).toEqual(["src/two.ts", "src/one.ts"]);
  expect(embed.mock.calls[0]?.[0].task).toBe("RETRIEVAL_QUERY");
  expect(embed.mock.calls[1]?.[0].task).toBe("RETRIEVAL_DOCUMENT");
});
it("never calls a provider without opt-in and private-source consent", async () => {
  const embed = vi.fn();
  await expect(rankWithEmbeddings({ files, query: "x", enabled: false, isPrivate: false, privateConsent: false, embed })).rejects.toThrow("EMBEDDINGS_NOT_ENABLED");
  await expect(rankWithEmbeddings({ files, query: "x", enabled: true, isPrivate: true, privateConsent: false, embed })).rejects.toThrow("CONSENT_REQUIRED");
  expect(embed).not.toHaveBeenCalled();
});
it("excludes secrets and redacts environment examples before provider calls", async () => {
  const embed = vi.fn().mockResolvedValueOnce([[1]]).mockResolvedValueOnce([[1]]);
  await rankWithEmbeddings({ files: [{ path: ".env", content: "SECRET=secret" }, { path: ".env.example", content: "TOKEN=secret\n" }], query: "token", enabled: true, isPrivate: false, privateConsent: false, embed });
  expect(embed.mock.calls[1]?.[0].texts).toEqual(["TOKEN=\n"]);
});
it("rejects malformed vectors, mismatched dimensions and zero norms", async () => {
  for (const documents of [[[0]], [[1, 2]], [[NaN]]]) {
    const embed = vi.fn().mockResolvedValueOnce([[1]]).mockResolvedValueOnce(documents);
    await expect(rankWithEmbeddings({ files: files.slice(0, 1), query: "x", enabled: true, isPrivate: false, privateConsent: false, embed })).rejects.toThrow();
  }
});
