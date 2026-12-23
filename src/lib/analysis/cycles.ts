import type { ImportEdge } from "./importGraph";

/** Iterative Tarjan SCCs avoid overflowing the call stack on large repositories. */
export function findCycles(nodes: string[], edges: ImportEdge[]): string[][] {
  const adjacency = new Map(nodes.map((node) => [node, [] as string[]]));
  for (const edge of edges)
    if (adjacency.has(edge.from) && adjacency.has(edge.to))
      adjacency.get(edge.from)!.push(edge.to);
  const indexes = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];
  let nextIndex = 0;
  interface Frame {
    node: string;
    next: number;
    parent?: string;
  }
  const enter = (node: string, parent?: string): Frame => {
    indexes.set(node, nextIndex);
    low.set(node, nextIndex++);
    stack.push(node);
    onStack.add(node);
    return { node, parent, next: 0 };
  };
  for (const node of nodes) {
    if (indexes.has(node)) continue;
    const frames = [enter(node)];
    while (frames.length) {
      const frame = frames[frames.length - 1]!;
      const neighbors = adjacency.get(frame.node)!;
      if (frame.next < neighbors.length) {
        const neighbor = neighbors[frame.next++]!;
        if (!indexes.has(neighbor)) frames.push(enter(neighbor, frame.node));
        else if (onStack.has(neighbor))
          low.set(
            frame.node,
            Math.min(low.get(frame.node)!, indexes.get(neighbor)!),
          );
      } else {
        frames.pop();
        if (frame.parent !== undefined)
          low.set(
            frame.parent,
            Math.min(low.get(frame.parent)!, low.get(frame.node)!),
          );
        if (low.get(frame.node) === indexes.get(frame.node)) {
          const component: string[] = [];
          let member: string;
          do {
            member = stack.pop()!;
            onStack.delete(member);
            component.push(member);
          } while (member !== frame.node);
          if (component.length > 1 || neighbors.includes(frame.node))
            cycles.push(component.sort());
        }
      }
    }
  }
  return cycles.sort((a, b) => a[0]!.localeCompare(b[0]!));
}
