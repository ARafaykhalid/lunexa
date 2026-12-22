import { expect, it } from "vitest";
import { chunkSource } from "./chunks";
import { searchFiles } from "@/lib/retrieval/search";
it("keeps bounded overlapping chunks and maps matches back to source lines", () => {
  const content = Array.from({ length: 180 }, (_, index) =>
    index === 150 ? "uniqueNeedleHere" : `line ${index} ordinary content`,
  ).join("\n");
  const chunks = chunkSource("src/file.ts", content);
  expect(chunks.length).toBeGreaterThan(1);
  expect(chunks.every((chunk) => chunk.content.length <= 1200)).toBe(true);
  expect(chunks[0]!.content.slice(-120)).toBe(chunks[1]!.content.slice(0, 120));
  expect(searchFiles(chunks, "unique needle here")[0]).toMatchObject({
    path: "src/file.ts",
    line: 151,
  });
});
it("splits very long lines without looping or losing their line number", () => {
  const chunks = chunkSource("long.txt", "a".repeat(10_000));
  expect(chunks.length).toBeGreaterThan(1);
  expect(
    chunks.every(
      (chunk) => chunk.startLine === 1 && chunk.content.length <= 1200,
    ),
  ).toBe(true);
});
