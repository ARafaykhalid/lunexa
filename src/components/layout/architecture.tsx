"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Button,
  Checkbox,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";

import { graphSchema, buildMap, type Graph } from "@/lib/analysis/mapData";
import { Viewer } from "./gitdiagram/viewer";
import { DiagramZoom } from "./diagramCanvas";

export function Architecture({
  repoId,
  onOpen,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
  isPrivate: boolean;
  onOpen: (path: string, line: number, endLine?: number) => void;
}) {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const details = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected) details.current?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);
  const [zoom, setZoom] = useState(1);
  const [query, setQuery] = useState("");
  const [isolate, setIsolate] = useState(false);
  const [extras, setExtras] = useState(false);
  const [files, setFiles] = useState(false);
  const [reset, setReset] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/repositories/${encodeURIComponent(repoId)}/architecture`, {
      signal: controller.signal,
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
    })
      .then(async (response) => {
        const parsed = graphSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setGraph(parsed.data.graph);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load the architecture view.");
      });
    return () => controller.abort();
  }, [repoId, browserOwner, retry]);
  const map = useMemo(
    () =>
      graph
        ? buildMap(graph, files, query, isolate ? selected : null, 48, extras)
        : null,
    [graph, files, query, isolate, selected, extras],
  );
  const moduleOf = (path: string) => map?.group(path) ?? path;
  const visible = map?.layout.nodes.map((node) => node.id) ?? [];
  const categories = graph
    ? [
        ["edges", "Imports", graph.edges.length],
        ["apiCalls", "Potential API calls", graph.apiCalls.length],
        ["components", "Potential component usage", graph.components.length],
        ["database", "Potential Prisma model access", graph.database.length],
        [
          "externalPackages",
          "Declared package references",
          graph.externalPackages.length,
        ],
        ["cycles", "Potential cycles", graph.cycles.length],
      ].filter(([, , count]) => Number(count) > 0)
    : [];
  return (
    <div className="mx-auto h-full max-w-7xl overflow-auto px-5 py-7 lg:px-6 lg:py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="display-title">Architecture</h1>
          <p className="mt-2 max-w-xl text-dense leading-5 text-fg-secondary">
            {map
              ? `${map.layout.nodes.length} of ${map.total} ${map.flat ? "files" : "groups"} · ${map.edges.length} connections`
              : null}
          </p>
        </div>
        {map && (
          <DiagramZoom
            onOut={() => setZoom((value) => Math.max(0.5, value - 0.2))}
            onFit={() => {
              setZoom(1);
              setReset((value) => value + 1);
            }}
            onIn={() => setZoom((value) => Math.min(2, value + 0.2))}
          />
        )}
      </div>
      {error && (
        <div className="mt-6">
          <p role="alert" className="text-dense text-danger">
            {error}
          </p>
          <Button
            className="mt-3"
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {!graph && !error && (
        <p role="status" className="mt-6 text-dense text-fg-secondary">
          Building architecture view…
        </p>
      )}
      {graph && map && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-bg p-3">
            {(!map.flat || files) && (
              <Button
                size="sm"
                onClick={() => {
                  setFiles(!files);
                  setSelected(null);
                  setIsolate(false);
                  setQuery("");
                }}
              >
                {files ? "Group folders" : "Show files"}
              </Button>
            )}
            <Input
              aria-label="Filter modules"
              placeholder="Filter modules…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(null);
                setIsolate(false);
              }}
              className="min-w-32 flex-1 bg-surface"
            />
            {map.extras && (
              <Checkbox
                checked={extras}
                label="Include tests & examples"
                onCheckedChange={(value) => {
                  setExtras(value === true);
                  setSelected(null);
                  setIsolate(false);
                }}
              />
            )}
            {selected && (
              <Checkbox
                checked={isolate}
                disabled={!selected}
                onCheckedChange={(checked) => setIsolate(checked === true)}
                label="Neighbors only"
              />
            )}
          </div>
          <section aria-label="Graph summary" className="mt-4 space-y-3">
            {visible.length ? (
              <>
                <Viewer
                  key={reset}
                  layout={map.layout}
                  edges={map.edges}
                  zoom={zoom}
                  link={(path, line) =>
                    `/r/${repoId}?path=${encodeURIComponent(path)}#L${line}`
                  }
                  onSelect={setSelected}
                />
                <section className="mt-4">
                  <h3 className="text-sm font-medium">Module index</h3>
                  <div
                    className="mt-2 flex max-h-36 flex-wrap gap-1 overflow-auto"
                    aria-label="Select a module"
                  >
                    {visible.map((name) => (
                      <Button
                        key={name}
                        aria-label={`Select ${name}`}
                        size="sm"
                        className="max-w-full truncate min-h-10 sm:min-h-8"
                        variant={selected === name ? "secondary" : "ghost"}
                        aria-pressed={selected === name}
                        onClick={() => {
                          setSelected(selected === name ? null : name);
                          setIsolate(false);
                        }}
                      >
                        {name}
                      </Button>
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <p className="text-dense text-fg-secondary">
                {graph.nodes.length
                  ? "No matching modules."
                  : "No supported source files found."}
              </p>
            )}
            {selected ? (
              <section
                ref={details}
                aria-label="Selected module details"
                className="max-h-72 min-w-0 overflow-auto rounded-md border border-border-subtle bg-surface p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="break-all text-base font-semibold">
                    {selected}
                  </h2>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelected(null);
                      setIsolate(false);
                    }}
                  >
                    Close
                  </Button>
                </div>

                <ul className="mt-3 space-y-1">
                  {map.paths
                    .filter((path) => moduleOf(path) === selected)
                    .slice(0, 100)
                    .map((path) => (
                      <li key={path}>
                        <button
                          className="break-all text-left font-mono text-xs text-accent-text hover:underline"
                          onClick={() => onOpen(path, 1)}
                        >
                          {path}
                        </button>
                      </li>
                    ))}
                </ul>
                <h3 className="mt-5 text-dense font-medium">Connections</h3>
                {map.links.filter(
                  (edge) =>
                    moduleOf(edge.from) === selected ||
                    moduleOf(edge.to) === selected,
                ).length === 0 ? (
                  <p className="mt-2 text-xs text-fg-muted">
                    No connections detected.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {map.links
                      .filter(
                        (edge) =>
                          moduleOf(edge.from) === selected ||
                          moduleOf(edge.to) === selected,
                      )
                      .slice(0, 100)
                      .map((edge, index) => (
                        <li
                          key={`${edge.from}:${edge.line}:${edge.to}:${index}`}
                          className="text-xs leading-5 text-fg-secondary"
                        >
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.from, edge.line)}
                          >
                            {edge.from}:{edge.line}
                          </button>
                          <span aria-hidden="true"> {edge.label} → </span>
                          <span className="sr-only"> connects to </span>
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.to, 1)}
                          >
                            {edge.to}
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
                {map.links.filter(
                  (edge) =>
                    moduleOf(edge.from) === selected ||
                    moduleOf(edge.to) === selected,
                ).length > 100 && (
                  <p className="mt-2 text-xs text-fg-muted">
                    First 100 connections shown.
                  </p>
                )}
                {map.paths.filter((path) => moduleOf(path) === selected)
                  .length > 100 && (
                  <p className="mt-2 text-xs text-fg-muted">
                    First 100 files shown. Use file search for the rest.
                  </p>
                )}
              </section>
            ) : null}
          </section>
          <section className="mt-8">
            <h2 className="text-base font-semibold">
              Source evidence ·{" "}
              {graph.edges.length +
                graph.apiCalls.length +
                graph.components.length +
                graph.database.length +
                graph.externalPackages.length +
                graph.cycles.length}{" "}
              total
            </h2>
            {categories.length > 0 && (
              <Tabs className="mt-3" defaultValue={String(categories[0]![0])}>
                <TabsList
                  aria-label="Source evidence"
                  className="flex-wrap border-none"
                >
                  {categories.map(([id, title, count]) => (
                    <TabsTrigger
                      className="mb-1 rounded-full border-none bg-bg text-xs aria-selected:bg-accent-subtle aria-selected:text-accent-text"
                      key={id}
                      value={String(id)}
                    >
                      {title} · {count}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {graph.edges.length > 0 && (
                  <TabsContent value="edges">
                    <ul className="mt-2 max-h-64 space-y-2 overflow-auto">
                      {graph.edges.slice(0, 100).map((edge) => (
                        <li
                          key={JSON.stringify(edge)}
                          className="break-all text-xs text-fg-secondary"
                        >
                          <button
                            className="text-accent-text"
                            onClick={() => onOpen(edge.from, edge.line)}
                          >
                            {edge.from}:{edge.line}
                          </button>{" "}
                          →{" "}
                          <button
                            className="text-accent-text"
                            onClick={() => onOpen(edge.to, 1)}
                          >
                            {edge.to}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {graph.edges.length > 100 && (
                      <p>First 100 imports shown.</p>
                    )}
                  </TabsContent>
                )}
                {graph.apiCalls.length > 0 && (
                  <TabsContent value="apiCalls">
                    <ul className="mt-3 space-y-2">
                      {graph.apiCalls.slice(0, 100).map((edge, index) => (
                        <li
                          key={`${edge.from}:${edge.line}:${edge.to}:${index}`}
                          className="text-xs leading-5 text-fg-secondary"
                        >
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.from, edge.line)}
                          >
                            {edge.from}:{edge.line}
                          </button>
                          <span> calls {edge.path} → </span>
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.to, 1)}
                          >
                            {edge.to}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {graph.apiCalls.length > 100 && (
                      <p className="mt-2 text-xs text-fg-muted">
                        First 100 API calls shown.
                      </p>
                    )}
                  </TabsContent>
                )}
                {graph.components.length > 0 && (
                  <TabsContent value="components">
                    <ul className="mt-3 space-y-2">
                      {graph.components.slice(0, 100).map((edge, index) => (
                        <li
                          key={`${edge.from}:${edge.line}:${edge.to}:${edge.component}:${index}`}
                          className="text-xs leading-5 text-fg-secondary"
                        >
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.from, edge.line)}
                          >
                            {edge.from}:{edge.line}
                          </button>
                          <span> renders {edge.component} → </span>
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.to, 1)}
                          >
                            {edge.to}
                          </button>
                          <span> · </span>
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.from, edge.importLine)}
                          >
                            import:{edge.importLine}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {graph.components.length > 100 && (
                      <p className="mt-2 text-xs text-fg-muted">
                        First 100 component uses shown.
                      </p>
                    )}
                  </TabsContent>
                )}
                {graph.database.length > 0 && (
                  <TabsContent value="database">
                    <ul className="mt-3 space-y-2">
                      {graph.database.slice(0, 100).map((edge, index) => (
                        <li
                          key={`${edge.from}:${edge.line}:${edge.schema}:${edge.model}:${index}`}
                          className="text-xs leading-5 text-fg-secondary"
                        >
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.from, edge.line)}
                          >
                            {edge.from}:{edge.line}
                          </button>
                          <span>
                            {" "}
                            calls {edge.client}.
                            {edge.model[0]!.toLowerCase() + edge.model.slice(1)}
                            .{edge.operation} →{" "}
                          </span>
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() => onOpen(edge.schema, edge.modelLine)}
                          >
                            {edge.schema}:{edge.modelLine}
                          </button>
                          <span> · </span>
                          <button
                            className="break-all text-left font-mono text-accent-text hover:underline"
                            onClick={() =>
                              onOpen(edge.from, edge.constructorLine)
                            }
                          >
                            client:{edge.constructorLine}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {graph.database.length > 100 && (
                      <p className="mt-2 text-xs text-fg-muted">
                        First 100 model accesses shown.
                      </p>
                    )}
                  </TabsContent>
                )}
                {graph.externalPackages.length > 0 && (
                  <TabsContent value="externalPackages">
                    <ul className="mt-3 space-y-2">
                      {graph.externalPackages
                        .slice(0, 100)
                        .map((edge, index) => (
                          <li
                            key={`${edge.from}:${edge.line}:${edge.specifier}:${index}`}
                            className="text-xs leading-5 text-fg-secondary"
                          >
                            <button
                              className="break-all text-left font-mono text-accent-text hover:underline"
                              onClick={() => onOpen(edge.from, edge.line)}
                            >
                              {edge.from}:{edge.line}
                            </button>
                            <span>
                              {" "}
                              imports {edge.specifier} · declared in{" "}
                            </span>
                            <button
                              className="break-all text-left font-mono text-accent-text hover:underline"
                              onClick={() =>
                                onOpen(edge.manifest, edge.manifestLine)
                              }
                            >
                              {edge.manifest}:{edge.manifestLine}
                            </button>
                          </li>
                        ))}
                    </ul>
                    {graph.externalPackages.length > 100 && (
                      <p className="mt-2 text-xs text-fg-muted">
                        First 100 package references shown.
                      </p>
                    )}
                  </TabsContent>
                )}
                {graph.cycles.length > 0 && (
                  <TabsContent value="cycles">
                    <p className="mt-1 text-xs text-fg-muted">
                      Based on heuristic import parsing; review the source to
                      confirm.
                    </p>
                    <ul className="mt-3 space-y-2">
                      {graph.cycles.slice(0, 20).map((cycle, index) => (
                        <li
                          key={index}
                          className="flex flex-wrap gap-x-2 gap-y-1"
                        >
                          {cycle.map((path) => (
                            <button
                              key={path}
                              className="break-all text-left font-mono text-xs text-accent-text hover:underline"
                              onClick={() => onOpen(path, 1)}
                            >
                              {path}
                            </button>
                          ))}
                        </li>
                      ))}
                    </ul>
                    {graph.cycles.length > 20 && (
                      <p className="mt-2 text-xs text-fg-muted">
                        First 20 cycles shown.
                      </p>
                    )}
                  </TabsContent>
                )}
              </Tabs>
            )}
          </section>
        </>
      )}
    </div>
  );
}
