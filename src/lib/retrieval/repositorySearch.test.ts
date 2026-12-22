import { expect, it } from "vitest";
import { searchRepository } from "./repositorySearch";
it("boosts matching declarations and identifies why a result ranked", () => {
  const files = [
    {
      path: "src/auth.ts",
      content: "export function verifySession() { return true }",
    },
    {
      path: "test/auth.test.ts",
      content: "verifySession(); verifySession(); verifySession();",
    },
  ];
  const result = searchRepository(files, "verify session");
  expect(result[0]).toMatchObject({
    path: "src/auth.ts",
    line: 1,
    reason: "Heuristic symbol: verifySession",
  });
});
