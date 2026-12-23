"use client";

import { useEffect, useMemo, useState } from "react";
import { buildMap, graphSchema, type Graph } from "@/lib/analysis/mapData";
import { DiagramZoom } from "./diagramCanvas";
import { Viewer } from "./gitdiagram/viewer";

export function ImportMap({
  repoId,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
}) {
  const [graph, setGraph] = useState<Graph>();
  const [zoom, setZoom] = useState(1);
  const [reset, setReset] = useState(0);
  const map = useMemo(
    () => (graph ? buildMap(graph, graph.nodes.length <= 30) : null),
    [graph],
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    void fetch(`/api/repositories/${repoId}/architecture`, {
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
      signal: request.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const parsed = graphSchema.parse(await response.json());
        if (!request.signal.aborted) setGraph(parsed.graph);
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true);
      });
    return () => request.abort();
  }, [repoId, browserOwner]);
  if (failed)
    return (
      <p role="alert" className="mt-3 text-dense text-danger">
        Could not load imports. Open Architecture to retry.
      </p>
    );
  if (!map)
    return (
      <p role="status" className="mt-3 text-dense text-fg-muted">
        Reading source…
      </p>
    );
  if (!map.layout.nodes.length)
    return (
      <p className="mt-3 text-dense text-fg-secondary">
        No supported source files found.
      </p>
    );
  return (
    <div className="mt-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-fg-secondary">
          {map.layout.nodes.length} of {map.total} nodes · {map.edges.length}{" "}
          connections
        </span>
        <DiagramZoom
          onOut={() => setZoom((value) => Math.max(0.4, value - 0.2))}
          onFit={() => {
            setZoom(1);
            setReset((value) => value + 1);
          }}
          onIn={() => setZoom((value) => Math.min(2, value + 0.2))}
        />
      </div>
      <Viewer
        key={reset}
        layout={map.layout}
        edges={map.edges}
        zoom={zoom}
        link={(path, line) =>
          `/r/${repoId}?path=${encodeURIComponent(path)}#L${line}`
        }
      />
    </div>
  );
}
