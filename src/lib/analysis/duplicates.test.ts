import { expect, it } from "vitest";
import { findDuplicateBlocks } from "./duplicates";
it("finds repeated nontrivial blocks across files with source locations", () => {
  const block = Array.from(
    { length: 6 },
    (_, index) =>
      `const meaningfulValue${index} = calculateSomething(${index});`,
  ).join("\n");
  const result = findDuplicateBlocks([
    { path: "a.ts", content: block },
    { path: "b.ts", content: block },
    { path: "secret.ts", excluded: "sensitive" },
  ]);
  expect(result.blocks).toEqual([
    { path: "b.ts", line: 1, otherPath: "a.ts", otherLine: 1 },
  ]);
  expect(result.partial).toBe(false);
});
it("does not report short trivial blocks", () => {
  expect(
    findDuplicateBlocks([
      { path: "a.ts", content: "x\ny\nz\na\nb\nc" },
      { path: "b.ts", content: "x\ny\nz\na\nb\nc" },
    ]).blocks,
  ).toEqual([]);
});
