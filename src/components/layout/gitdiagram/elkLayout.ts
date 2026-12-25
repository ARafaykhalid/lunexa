import type { ElkNode } from "elkjs/lib/elk-api";
import type { CarvedLayout } from "./carvedLayout";

// Use synthetic ELK identifiers so repository paths never collide with internal keys.
export async function routeMap(
  input: CarvedLayout,
  vertical: boolean,
): Promise<CarvedLayout> {
  const { default: Elk } = await import("elkjs/lib/elk.bundled.js");
  const ids = new Map(input.nodes.map((node, index) => [node.id, "n" + index]));
  const labels = new Map(input.labels.map((label) => [label.id, label.text]));
  const graph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": vertical ? "DOWN" : "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.spacing.nodeNode": vertical ? "20" : "32",
      "elk.padding": "[top=16,left=16,bottom=16,right=16]",
      "elk.layered.spacing.nodeNodeBetweenLayers": vertical ? "38" : "60",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
    },
    children: input.nodes.map((node) => ({
      id: ids.get(node.id)!,
      width: node.w,
      height: node.h,
    })),
    edges: input.edges.map((edge) => {
      const text = labels.get(edge.id);
      return {
        id: edge.id,
        sources: [ids.get(edge.from)!],
        targets: [ids.get(edge.to)!],
        labels: text
          ? [{ text, width: Math.min(220, text.length * 6 + 16), height: 20 }]
          : [],
      };
    }),
  };
  const output: ElkNode = await new Elk().layout(graph);
  const nodes = new Map(output.children?.map((n) => [n.id, n]));
  const routes = new Map(output.edges?.map((e) => [e.id, e]));
  const result: CarvedLayout = {
    viewBox: { x: 0, y: 0, w: output.width!, h: output.height! },
    nodes: input.nodes.map((node) => {
      const pos = nodes.get(ids.get(node.id)!)!;
      return { ...node, x: pos.x!, y: pos.y! };
    }),
    groups: [],
    edges: [],
    labels: [],
  };
  for (const edge of input.edges) {
    const routed = routes.get(edge.id)!;
    const section = routed.sections?.[0];
    if (!section) throw new Error("Missing edge route");
    const points = [
      section.startPoint,
      ...(section.bendPoints ?? []),
      section.endPoint,
    ];
    result.edges.push({
      ...edge,
      d: points.map(({ x, y }, i) => (i ? "L" : "M") + x + "," + y).join(" "),
    });
    const label = routed.labels?.[0];
    if (label?.text)
      result.labels.push({
        id: edge.id,
        text: label.text,
        x: label.x!,
        y: label.y!,
        w: label.width!,
        h: label.height!,
      });
  }
  return result;
}
