import { expect, it } from "vitest";
import { highlightSource } from "./highlight";
it("returns text tokens with syntax categories and no HTML rendering", async () => {
  const input = 'const x = "<script>"; // comment';
  const lines = await highlightSource("src/index.ts", input);
  expect(lines).not.toBeNull();
  expect(
    lines!
      .flat()
      .map((token) => token.text)
      .join(""),
  ).toBe(input);
  expect(lines!.flat()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ text: "const", kind: "keyword" }),
      expect.objectContaining({ kind: "comment" }),
    ]),
  );
});
it("keeps large and unsupported files on the plain-text path", async () => {
  expect(await highlightSource("large.ts", "x".repeat(30_001))).toBeNull();
  expect(await highlightSource("unknown.xyz", "hello")).toBeNull();
});
