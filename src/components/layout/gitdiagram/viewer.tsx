"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DiagramLayout } from "@/lib/analysis/diagramLayout";
import type { Diagram } from "@/schemas/ai/diagram";
import { DiagramCanvas, diagramSize } from "../diagramCanvas";
import { useDiagramMeasure } from "./diagramMeasure";
import { routeMap } from "./elkLayout";
import { carveLayout } from "./carvedGeometry";
import type { CarvedLayout, CarvedTone } from "./carvedLayout";

const tones: CarvedTone[] = [
  "toneBlue",
  "toneMint",
  "toneIndigo",
  "toneAmber",
  "toneRose",
  "toneTeal",
];

function drawing(
  layout: DiagramLayout,
  edges: Diagram["edges"],
  link: (path: string, line: number) => string | null,
  vertical: boolean,
): CarvedLayout {
  const ranks = [...new Set(layout.nodes.map((n) => n.rank))];
  const rows = ranks.map((rank) => layout.nodes.filter((n) => n.rank === rank));
  const columns = Math.max(1, ...rows.map((row) => row.length));
  const nodes = layout.nodes.map((n) => ({
    id: n.id,
    title: n.label,
    detail: null,
    file:
      vertical || n.label === n.citations[0]!.path
        ? null
        : n.citations[0]!.path,
    href: link(n.citations[0]!.path, n.citations[0]!.startLine),
    x: vertical
      ? 16 +
        220 *
          ((rows[n.rank]?.indexOf(n) ?? 0) +
            (columns - (rows[n.rank]?.length ?? 1)) / 2)
      : n.x * 1.3,
    y: vertical ? 18 + n.rank * 164 : n.y * 1.45,
    w: vertical ? Math.min(210, Math.max(98, n.label.length * 8 + 28)) : 180,
    h: vertical ? 44 : 58,
    shape: "rect" as const,
    tone: tones[n.rank % tones.length]!,
  }));
  const map = new Map(nodes.map((n) => [n.id, n]));
  const result: CarvedLayout = {
    viewBox: {
      x: 0,
      y: 0,
      w: vertical ? columns * 220 : layout.width * 1.3,
      h: vertical ? rows.length * 164 : layout.height * 1.45,
    },
    nodes,
    edges: [],
    labels: [],
    groups: [],
  };
  edges.forEach(({ from, to, label }, i) => {
    const a = map.get(from),
      b = map.get(to);
    if (!a || !b) return;
    const id = "edge" + i;
    if (vertical) {
      const x = a.x + a.w / 2,
        y = a.y + a.h,
        u = b.x + b.w / 2;
      const same = a.y === b.y;
      const mid = same ? y + 32 : (y + b.y) / 2;
      result.edges.push({
        id,
        from,
        to,
        d: `M${x},${y} L${x},${mid} L${u},${mid} L${u},${same ? b.y + b.h : b.y}`,
      });
      if (label && label !== "imports" && label !== "dependencies")
        result.labels.push({
          id,
          text: label,
          x: (x + u) / 2 - 50,
          y: mid - 10,
          w: 100,
          h: 20,
        });
      return;
    }
    const x = a.x + a.w,
      y = a.y + a.h / 2,
      v = b.y + b.h / 2;
    const mid = (x + b.x) / 2;
    const back = b.x <= a.x;
    const track = Math.max(x, b.x + b.w) + 24 + (i % 5) * 8;
    const d = back
      ? `M${x},${y} L${track},${y} L${track},${v} L${b.x + b.w},${v}`
      : `M${x},${y} L${mid},${y} L${mid},${v} L${b.x},${v}`;
    result.edges.push({ id, from, to, d });
    if (label && label !== "imports" && label !== "dependencies")
      result.labels.push({
        id,
        text: label,
        x: (back ? track : mid) - 50,
        y: (y + v) / 2 - 10,
        w: 100,
        h: 20,
      });
  });
  return result;
}

export function Viewer({
  layout,
  edges,
  link,
  zoom = 1,
  onSelect,
}: {
  layout: DiagramLayout;
  edges: Diagram["edges"];
  link: (path: string, line: number) => string | null;
  zoom?: number;
  onSelect?: (id: string) => void;
}) {
  const measure = useDiagramMeasure();
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!viewport.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  const vertical = width > 0 && width < 760;
  const input = useMemo(
    () => drawing(layout, edges, () => null, vertical),
    [layout, edges, vertical],
  );
  const [routed, setRouted] = useState<{
    input: CarvedLayout;
    result: CarvedLayout;
  }>();
  useEffect(() => {
    let cancelled = false;
    void routeMap(input, vertical)
      .then((result) => {
        if (!cancelled) setRouted({ input, result });
      })
      .catch(() => {
        if (!cancelled) setRouted({ input, result: input });
      });
    return () => {
      cancelled = true;
    };
  }, [input, vertical]);
  const current = routed?.input === input ? routed.result : null;
  const geometry = useMemo(() => {
    if (!measure || !current) return null;
    const nodes = current.nodes.map((node) => {
      const citation = layout.byId.get(node.id)!.citations[0]!;
      return {
        ...node,
        href: onSelect ? null : link(citation.path, citation.startLine),
      };
    });
    return carveLayout({ ...current, nodes }, { scale: 1, measure });
  }, [current, layout, link, measure, onSelect]);
  const fit =
    geometry && width
      ? Math.min(
          1,
          width / diagramSize(geometry).width,
          540 / diagramSize(geometry).height,
        )
      : 1;
  return (
    <DiagramCanvas
      frame={viewport}
      layout={routed?.result === input ? "fallback" : "elk"}
      geometry={geometry}
      onSelect={onSelect}
      scale={zoom <= 1 ? zoom * fit : fit + (zoom - 1) * 1.3}
    />
  );
}
