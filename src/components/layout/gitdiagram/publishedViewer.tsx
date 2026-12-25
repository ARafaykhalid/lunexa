"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GitDiagram } from "@/schemas/ai/gitdiagram";
import { DiagramCanvas, DiagramZoom, diagramSize } from "../diagramCanvas";
import type { Measure } from "./carvedGeometry";
import { carveForViewer, stretchRows } from "./viewerCarving";

export function PublishedViewer({
  diagram,
  stale,
  repoId,
}: {
  diagram: GitDiagram;
  stale: boolean;
  repoId: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const { width, height } = viewport;
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    if (!frame.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setViewport({
          width: entry.contentRect.width,
          height: window.innerHeight * 0.7 - 34,
        });
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const spacing = width && width < 640 ? diagram.phone : diagram.desk;
  const geometry = useMemo(() => {
    const { title, file, group, label } = diagram.text.widths;
    const widths = {
      title: new Map(title),
      file: new Map(file),
      group: new Map(group),
      label: new Map(label),
    };
    const measure: Measure = (text, kind) =>
      widths[kind].get(text) ?? text.length * 8;
    measure.size = diagram.text.size;
    const nodes = diagram.layout.nodes.map((node) => ({
      ...node,
      href:
        !stale && node.href
          ? `/r/${repoId}?path=${encodeURIComponent(node.href)}`
          : null,
    }));
    return carveForViewer(
      stretchRows({ ...diagram.layout, nodes }, spacing.stretch),
      spacing.scale,
      measure,
    );
  }, [diagram, repoId, spacing, stale]);
  const size = diagramSize(geometry);
  const fit =
    width && height > 0
      ? Math.min(1, width / size.width, height / size.height)
      : 1;

  return (
    <div className="mt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-fg-secondary">
          {diagram.layout.nodes.length} components ·{" "}
          {diagram.layout.edges.length} connections
        </span>
        <DiagramZoom
          onOut={() => setZoom((value) => Math.max(0.5, value - 0.25))}
          onFit={() => {
            setZoom(1);
            frame.current?.scrollTo(0, 0);
          }}
          onIn={() => setZoom((value) => Math.min(3, value + 0.25))}
        />
      </div>
      <DiagramCanvas
        frame={frame}
        label="Published architecture map"
        geometry={geometry}
        scale={zoom <= 1 ? fit * zoom : fit + (zoom - 1)}
      />
      {diagram.explanation && (
        <section className="mt-5">
          <h3 className="text-sm font-semibold">Explanation</h3>
          <p className="mt-2 max-h-52 overflow-auto whitespace-pre-line text-dense leading-6 text-fg-secondary">
            {diagram.explanation}
          </p>
        </section>
      )}
    </div>
  );
}
