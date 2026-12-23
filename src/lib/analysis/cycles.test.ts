import { expect, it } from "vitest";
import { findCycles } from "./cycles";
it("finds strongly connected groups without marking a one-way chain as a cycle", () => {
  const edges = [
    { from: "a", to: "b", line: 1 },
    { from: "b", to: "a", line: 2 },
    { from: "b", to: "c", line: 3 },
    { from: "c", to: "d", line: 4 },
  ];
  expect(findCycles(["a", "b", "c", "d"], edges)).toEqual([["a", "b"]]);
});
it("handles a deep graph without recursive stack overflow", () => {
  const nodes = Array.from({ length: 20_000 }, (_, i) => String(i));
  const edges = nodes
    .slice(1)
    .map((node, i) => ({ from: String(i), to: node, line: 1 }));
  expect(findCycles(nodes, edges)).toEqual([]);
});
