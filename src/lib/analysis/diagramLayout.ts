import type { Diagram } from "@/schemas/ai/diagram";

const nodeWidth = 220;
const nodeHeight = 72;
const horizontalGap = 94;
const verticalGap = 38;
const padding = 44;

export type DiagramLayoutNode = Diagram["nodes"][number] & {
  x: number;
  y: number;
  rank: number;
};

export interface DiagramLayout {
  nodes: DiagramLayoutNode[];
  byId: Map<string, DiagramLayoutNode>;
  width: number;
  height: number;
}

/** Place the diagram left-to-right using source flow, then reduce crossings in each layer. */
export function layoutDiagram(diagram: Pick<Diagram, "nodes" | "edges">): DiagramLayout {
  const ids = diagram.nodes.map((node) => node.id);
  const outgoing = new Map(ids.map((id) => [id, [] as string[]]));
  const incoming = new Map(ids.map((id) => [id, [] as string[]]));
  for (const edge of diagram.edges) {
    if (!outgoing.has(edge.from) || !incoming.has(edge.to)) continue;
    outgoing.get(edge.from)!.push(edge.to);
    incoming.get(edge.to)!.push(edge.from);
  }

  const indegree = new Map(ids.map((id) => [id, incoming.get(id)!.length]));
  const ranks = new Map(ids.map((id) => [id, 0]));
  const queue = ids.filter((id) => indegree.get(id) === 0);
  const ordered = new Set<string>();
  for (let index = 0; index < queue.length; index++) {
    const from = queue[index]!;
    ordered.add(from);
    for (const to of outgoing.get(from)!) {
      ranks.set(to, Math.max(ranks.get(to)!, ranks.get(from)! + 1));
      indegree.set(to, indegree.get(to)! - 1);
      if (indegree.get(to) === 0) queue.push(to);
    }
  }

  // Cycles cannot be topologically ranked. Keep their remaining nodes together after any
  // acyclic predecessors so the diagram remains finite and the cycle stays visible.
  const cycleRank = Math.max(0, ...[...ranks.values()]);
  for (const id of ids) {
    if (!ordered.has(id)) ranks.set(id, cycleRank);
  }

  const rankValues = [...new Set(ranks.values())].sort((a, b) => a - b);
  const compressedRank = new Map(rankValues.map((rank, index) => [rank, index]));
  const layers = new Map<number, string[]>();
  for (const id of ids) {
    const rank = compressedRank.get(ranks.get(id)!)!;
    ranks.set(id, rank);
    const layer = layers.get(rank) ?? [];
    layer.push(id);
    layers.set(rank, layer);
  }

  const layerIndexes = () => {
    const result = new Map<string, number>();
    for (const layer of layers.values()) layer.forEach((id, index) => result.set(id, index));
    return result;
  };
  const rankCount = layers.size;
  for (let pass = 0; pass < 4; pass++) {
    for (let rank = 1; rank < rankCount; rank++) {
      const indexes = layerIndexes();
      layers.get(rank)!.sort((a, b) => {
        const score = (id: string) => {
          const neighbors = incoming.get(id)!.filter((other) => ranks.get(other)! < rank);
          return neighbors.length
            ? neighbors.reduce((sum, other) => sum + indexes.get(other)!, 0) / neighbors.length
            : indexes.get(id)!;
        };
        return score(a) - score(b);
      });
    }
    for (let rank = rankCount - 2; rank >= 0; rank--) {
      const indexes = layerIndexes();
      layers.get(rank)!.sort((a, b) => {
        const score = (id: string) => {
          const neighbors = outgoing.get(id)!.filter((other) => ranks.get(other)! > rank);
          return neighbors.length
            ? neighbors.reduce((sum, other) => sum + indexes.get(other)!, 0) / neighbors.length
            : indexes.get(id)!;
        };
        return score(a) - score(b);
      });
    }
  }

  const nodes: DiagramLayoutNode[] = [];
  for (const [rank, layer] of layers) {
    layer.forEach((id, index) => {
      const source = diagram.nodes.find((node) => node.id === id)!;
      nodes.push({
        ...source,
        x: padding + rank * (nodeWidth + horizontalGap),
        y: padding + index * (nodeHeight + verticalGap),
        rank,
      });
    });
  }
  const maxRows = Math.max(1, ...[...layers.values()].map((layer) => layer.length));
  const width = padding * 2 + Math.max(1, rankCount) * nodeWidth + Math.max(0, rankCount - 1) * horizontalGap;
  const height = padding * 2 + maxRows * nodeHeight + Math.max(0, maxRows - 1) * verticalGap;
  return { nodes, byId: new Map(nodes.map((node) => [node.id, node])), width, height };
}
