import { expect, it } from "vitest";
import { layoutDiagram } from "./diagramLayout";

const citation = { path: "src/app.ts", startLine: 1, endLine: 1 };
const node = (id: string) => ({ id, label: id, description: id, citations: [citation] });
const edge = (from: string, to: string) => ({ from, to, label: "calls", citations: [citation] });

it("lays out a directed architecture flow from left to right", () => {
  const layout = layoutDiagram({
    nodes: [node("ui"), node("api"), node("db")],
    edges: [edge("ui", "api"), edge("api", "db")],
  });
  expect(layout.byId.get("ui")!.x).toBeLessThan(layout.byId.get("api")!.x);
  expect(layout.byId.get("api")!.x).toBeLessThan(layout.byId.get("db")!.x);
  expect(layout.width).toBeGreaterThan(layout.height);
});

it("keeps disconnected nodes and cycles finite", () => {
  const layout = layoutDiagram({
    nodes: [node("a"), node("b"), node("c")],
    edges: [edge("a", "b"), edge("b", "a")],
  });
  expect(layout.nodes).toHaveLength(3);
  expect(layout.nodes.every((item) => Number.isFinite(item.x) && Number.isFinite(item.y))).toBe(true);
  expect(layout.byId.has("c")).toBe(true);
});
