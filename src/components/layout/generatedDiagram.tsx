"use client";

import { syntax } from "@/components/ui";
import { ReferenceDialog } from "./referenceDialog";

import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { Button, Checkbox } from "@/components/ui";
import { listBrowserArtifacts, saveBrowserArtifact } from "@/lib/browser/repositoryStore";
import { isSnapshotStale } from "@/lib/snapshot";
import { diagramArtifactSchema } from "@/schemas/ai/diagramArtifact";
import { diagramExplanationSchema, type Diagram, type DiagramExplanation } from "@/schemas/ai/diagram";
import { DiagramZoom } from "./diagramCanvas";
import { ImportMap } from "./importMap";
import { PublishedViewer } from "./gitdiagram/publishedViewer";
import { Viewer } from "./gitdiagram/viewer";
import { layoutDiagram } from "@/lib/analysis/diagramLayout";
import { BrowserRecoveryError, withBrowserMutation } from "@/lib/browser/mutationLease";

const statusSchema = z.object({ configured: z.boolean() });
const savedResponseSchema = z.object({ artifact: diagramArtifactSchema.nullable(), stale: z.boolean() });
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
const artifactEventSchema = z.object({ artifact: diagramArtifactSchema });
const explanationEventSchema = z.object({ explanation: diagramExplanationSchema });

function mermaid(diagram: Diagram) {
  const indexes = new Map(diagram.nodes.map((node, index) => [node.id, `n${index}`]));
  const safe = (text: string) => text.replace(/[\r\n"<>\[\]{}|;`]/g, " ").slice(0, 100);
  return [
    "flowchart LR",
    ...diagram.nodes.map((node) => `  ${indexes.get(node.id)}["${safe(node.label)}"]`),
    ...diagram.edges.map((edge) => `  ${indexes.get(edge.from)} -->|"${safe(edge.label)}"| ${indexes.get(edge.to)}`),
  ].join("\n");
}

function dispatchDiagramEvent(
  block: string,
  onExplanation: (claim: DiagramExplanation) => void,
  onStatus: (message: string) => void,
): ReturnType<typeof diagramArtifactSchema.parse> | undefined {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return undefined;
  const value: unknown = JSON.parse(data.join("\n"));
  if (event === "status") {
    const parsed = z.object({ message: z.string() }).safeParse(value);
    if (parsed.success) onStatus(parsed.data.message);
  } else if (event === "explanation") {
    const parsed = explanationEventSchema.safeParse(value);
    if (parsed.success) onExplanation(parsed.data.explanation);
  } else if (event === "diagram") {
    const parsed = artifactEventSchema.safeParse(value);
    if (!parsed.success) throw new Error("The generated diagram was invalid.");
    return parsed.data.artifact;
  } else if (event === "error") {
    const parsed = errorSchema.safeParse(value);
    throw new Error(parsed.data?.error.message ?? "Could not generate a diagram.");
  }
  return undefined;
}

async function readDiagramStream(
  response: Response,
  onExplanation: (claim: DiagramExplanation) => void,
  onStatus: (message: string) => void,
) {
  if (!response.body) throw new Error("The diagram stream was unavailable.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let artifact: ReturnType<typeof diagramArtifactSchema.parse> | undefined;
  const consume = (chunk: string) => {
    buffer += chunk;
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      artifact = dispatchDiagramEvent(block, onExplanation, onStatus) ?? artifact;
    }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      consume(decoder.decode(value, { stream: !done }));
      if (done) break;
    }
    if (buffer.trim())
      artifact = dispatchDiagramEvent(buffer, onExplanation, onStatus) ?? artifact;
  } finally {
    reader.releaseLock();
  }
  if (!artifact) throw new Error("The diagram stream ended before a diagram was ready.");
  return artifact;
}

export function GeneratedDiagram({
  autoStart = false,
  allowPublished = false,
  repoId,
  isPrivate,
  onOpen,
  browserOwner,
  snapshot,
}: {
  autoStart?: boolean;
  allowPublished?: boolean;
  repoId: string;
  browserOwner?: string;
  snapshot?: { importedAt: string; snapshotKey?: string };
  isPrivate: boolean;
  onOpen: (path: string, line: number, endLine?: number) => void;
}) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [consent, setConsent] = useState(false);
  const [artifact, setArtifact] = useState<ReturnType<typeof diagramArtifactSchema.parse> | null>(null);
  const [stale, setStale] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [reset, setReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [streamedExplanation, setStreamedExplanation] = useState<DiagramExplanation[]>([]);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  const diagramRef = useRef<SVGSVGElement>(null);
  const diagram = artifact && "diagram" in artifact ? artifact.diagram : null;
  const published = artifact && "gitDiagram" in artifact ? artifact.gitDiagram : null;
  const layout = useMemo(() => diagram ? layoutDiagram(diagram) : null, [diagram]);
  const snapshotAt = snapshot?.importedAt;
  const snapshotKey = snapshot?.snapshotKey;

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/ai/status", { signal: controller.signal })
      .then((response) => response.json())
      .then((value: unknown) => {
        const parsed = statusSchema.safeParse(value);
        setConfigured(parsed.success && parsed.data.configured);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfigured(false);
      });

    if (browserOwner) {
      void listBrowserArtifacts(browserOwner, repoId)
        .then((artifacts) => {
          const saved = artifacts.find((item) => item.kind === "diagram");
          if (saved?.kind === "diagram") {
            setArtifact(saved.value);
            setStale(snapshotAt ? isSnapshotStale(saved.value, { importedAt: snapshotAt, snapshotKey }) : false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setMessage("Could not load the saved diagram from this browser.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setRestoring(false);
        });
    } else {
      void fetch(`/api/repositories/${encodeURIComponent(repoId)}/diagram`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          const parsed = savedResponseSchema.safeParse(await response.json());
          if (!response.ok || !parsed.success) throw new Error();
          setArtifact(parsed.data.artifact);
          setStale(parsed.data.stale);
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setMessage("Could not load the saved diagram.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setRestoring(false);
        });
    }
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [repoId, browserOwner, snapshotAt, snapshotKey]);

  async function generate(usePublished = false, fallback = false) {
    setLoading(true);
    setMessage("");
    setStreamedExplanation([]);
    const controller = new AbortController();
    active.current = controller;
    try {
      const run = async (leaseHeaders: Record<string, string>, signal?: AbortSignal) => {
        const post = (source: "gitdiagram" | undefined) =>
          fetch(`/api/repositories/${encodeURIComponent(repoId)}/diagram`, {
            method: "POST",
            headers: {
              Accept: source ? "application/json" : "text/event-stream",
              "Content-Type": "application/json",
              ...leaseHeaders,
            },
            body: JSON.stringify({ consent, source }),
            signal: signal ?? controller.signal,
          });
        let source: "gitdiagram" | undefined = usePublished ? "gitdiagram" : undefined;
        let response = await post(source);
        if (source && fallback && configured && (response.status === 404 || response.status === 502)) {
          await response.body?.cancel();
          source = undefined;
          response = await post(source);
        } else if (source && fallback && response.status === 404) {
          await response.body?.cancel();
          return;
        }
        if (!response.ok) {
          const data: unknown = await response.json();
          const error = errorSchema.safeParse(data);
          throw new Error(error.data?.error.message ?? "Could not load a diagram.");
        }
        const result = source
          ? artifactEventSchema.parse(await response.json()).artifact
          : await readDiagramStream(
              response,
              (claim) => setStreamedExplanation((current) => [...current, claim]),
              setMessage,
            );
        setArtifact(result);
        setStale(false);
        setMessage("");
        if (browserOwner) {
          try {
            await saveBrowserArtifact(browserOwner, {
              kind: "diagram",
              repoId,
              value: result,
            });
          } catch {
            setMessage("The diagram was generated, but browser storage could not save it. Copy or export it before leaving.");
          }
        }
      };
      if (browserOwner) {
        await withBrowserMutation(browserOwner, repoId, controller.signal, run);
      } else {
        await run({}, controller.signal);
      }
    } catch (error) {
      if (!controller.signal.aborted || error instanceof BrowserRecoveryError)
        setMessage(error instanceof Error ? error.message : "Could not generate a diagram. Try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
      }
    }
  }

  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || isPrivate || restoring || configured === null || started.current) return;
    const timer = window.setTimeout(() => {
      try {
        const intent = JSON.stringify([browserOwner, repoId, snapshotAt]);
        if (sessionStorage.getItem("lunexa:generate") !== intent) return;
        sessionStorage.removeItem("lunexa:generate");
      } catch { return; }
      if ((!configured && !allowPublished) || (artifact && !stale)) return;
      started.current = true;
      void generate(allowPublished, true);
    }, 0);
    return () => window.clearTimeout(timer);
  });

  async function copyMermaid() {
    if (!diagram && !published) return;
    try {
      await navigator.clipboard.writeText(published?.mermaid ?? mermaid(diagram!));
      setMessage("Mermaid source copied.");
    } catch {
      setMessage("Could not copy the diagram source.");
    }
  }

  async function downloadPng() {
    const svgElement = diagramRef.current;
    if (!svgElement || !layout) return;
    try {
      const svg = svgElement.cloneNode(true) as SVGSVGElement;
      const width = Math.round(layout.width * zoom);
      const height = Math.round(layout.height * zoom);
      svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      svg.setAttribute("width", String(width));
      svg.setAttribute("height", String(height));
      const styles = getComputedStyle(document.documentElement);
      const markup = new XMLSerializer().serializeToString(svg).replace(
        /var\((--[a-zA-Z0-9_-]+)(?:,\s*([^)]*))?\)/g,
        (_, name: string, fallback: string | undefined) => styles.getPropertyValue(name).trim() || fallback || "#777",
      );
      const source = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
      try {
        const image = new Image();
        await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve();
          image.onerror = () => reject(new Error("Image could not be rendered"));
          image.src = source;
        });
        const scale = Math.min(2, 3600 / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        context.fillStyle = styles.getPropertyValue("--surface").trim() || "#101114";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("PNG unavailable");
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "lunexa-architecture.png";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage("Architecture diagram downloaded.");
      } finally {
        URL.revokeObjectURL(source);
      }
    } catch {
      setMessage("Could not export the diagram as PNG.");
    }
  }

  const activeSelectedId = diagram?.nodes.some((item) => item.id === selected)
    ? selected
    : diagram?.nodes[0]?.id ?? null;
  const node = diagram?.nodes.find((item) => item.id === activeSelectedId);
  const explanations = loading && streamedExplanation.length
    ? streamedExplanation
    : diagram?.explanation ?? streamedExplanation;
  const markerId = `architecture-arrow-${repoId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

  return (
    <section aria-labelledby="diagram-heading" className="border-b border-border-subtle py-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="diagram-heading" className="text-sm font-medium text-fg-secondary">Architecture map</h2>
          {published && <p className="mt-1 text-xs text-fg-secondary">Published {artifact?.generatedAt.slice(0, 10)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {(diagram || published) && <Button size="sm" onClick={() => void copyMermaid()}>Copy Mermaid</Button>}
          {diagram && <Button size="sm" onClick={() => void downloadPng()}>Export PNG</Button>}
          {(allowPublished || configured !== false) && <Button
            size="sm"
            variant="primary"
            disabled={loading || configured === null || restoring || (isPrivate && !consent)}
            loading={loading}
            onClick={() => void generate(allowPublished, !published && configured === true)}
          >
            {diagram || published ? "Refresh map" : "Generate architecture map"}
          </Button>}
          {loading && <Button size="sm" onClick={() => active.current?.abort()}>Stop</Button>}
        </div>
      </div>

      {isPrivate && configured && (
        <div className="mt-3">
          <Checkbox
            checked={consent}
            onCheckedChange={(checked) => setConsent(checked === true)}
            label="I consent to sending relevant private repository source to Gemini for this architecture map."
          />
        </div>
      )}
      {!diagram && !published && !restoring && !loading && <ImportMap repoId={repoId} browserOwner={browserOwner} />}
      {stale && (
        <p role="status" className="mt-3 text-xs text-warning">
          Older snapshot. Refresh the map to open sources.
        </p>
      )}
      {message && <p role="status" className="mt-3 text-dense text-fg-secondary">{message}</p>}
      {loading && <p role="status" className="mt-3 text-dense text-fg-secondary">Mapping source…</p>}

      {published && <div className="mt-4">
        <PublishedViewer diagram={published} stale={stale} repoId={repoId} />
      </div>}

      {diagram && layout && (
        <div className="mt-5 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium">{diagram.title}</h3>
              <p className="mt-1 text-xs text-fg-muted">
                {diagram.nodes.length} components · {diagram.edges.length} connections
              </p>
            </div>
            <DiagramZoom onOut={() => setZoom(value => Math.max(0.65, value - 0.15))}
              onFit={() => { setZoom(1); setReset(value => value + 1); }}
              onIn={() => setZoom(value => Math.min(1.9, value + 0.15))} />
          </div>

          <div className="mt-3" role="group" aria-label={`${diagram.title} architecture map`}>
            <Viewer key={reset} layout={layout} edges={diagram.edges} zoom={zoom} link={(path,line)=>stale ? null : `/r/${repoId}?path=${encodeURIComponent(path)}#L${line}`} />
            <div hidden>
            <svg
              ref={diagramRef}
              width={Math.round(layout.width * zoom)}
              height={Math.round(layout.height * zoom)}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              role="img"
              aria-label={`${diagram.title} architecture map. Use the component buttons below to select a node.`}
              className="max-w-none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--fg-muted)" />
                </marker>
              </defs>
              {diagram.edges.map((edge, index) => {
                const from = layout.byId.get(edge.from);
                const to = layout.byId.get(edge.to);
                if (!from || !to) return null;
                const forward = to.rank > from.rank;
                const sx = forward ? from.x + 220 : from.x + 110;
                const sy = forward ? from.y + 36 : from.y + 72;
                const tx = forward ? to.x : to.x + 110;
                const ty = forward ? to.y + 36 : to.y + 72;
                const curve = Math.max(36, Math.abs(tx - sx) * 0.42);
                const cy = Math.max(sy, ty) + 48;
                const d = forward
                  ? `M ${sx} ${sy} C ${sx + curve} ${sy}, ${tx - curve} ${ty}, ${tx} ${ty}`
                  : `M ${sx} ${sy} C ${sx + 60} ${cy}, ${tx + 60} ${cy}, ${tx} ${ty}`;
                return (
                  <g key={`${edge.from}:${edge.to}:${index}`}>
                    <path d={d} fill="none" stroke="var(--fg-muted)" strokeWidth="1.25" markerEnd={`url(#${markerId})`} />
                  </g>
                );
              })}
              {layout.nodes.map((item) => (
                <g
                  key={item.id}
                  transform={`translate(${item.x} ${item.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.label}. ${item.citations[0]?.path ?? "No source path"}`}
                  aria-pressed={activeSelectedId === item.id}
                  onClick={() => setSelected(item.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected(item.id);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  <title>{item.description}</title>
                  <rect
                    x="0"
                    y="0"
                    width="220"
                    height="72"
                    rx="6"
                    fill="var(--surface)"
                    stroke={activeSelectedId === item.id ? "var(--accent)" : "var(--border-emphasis)"}
                    strokeWidth={activeSelectedId === item.id ? "2" : "1"}
                  />
                  <text x="14" y="27" fill="var(--fg)" fontSize="13" fontWeight="600">
                    {item.label.slice(0, 27)}{item.label.length > 27 ? "…" : ""}
                  </text>
                  <text x="14" y="51" fill="var(--fg-muted)" fontSize="10">
                    {(item.citations[0]?.path ?? "Source evidence").slice(0, 31)}
                  </text>
                </g>
              ))}
            </svg></div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2" aria-label="Diagram components">
            {diagram.nodes.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={activeSelectedId === item.id ? "secondary" : "ghost"}
                aria-pressed={activeSelectedId === item.id}
                onClick={() => setSelected(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>

          {node && (
            <div className="mt-4 grid gap-5 border-t border-border-subtle pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <section aria-label="Selected component">
                <h4 className="text-dense font-medium">{node.label}</h4>
                <p className="mt-1 text-dense leading-5 text-fg-secondary">{node.description}</p>
                <h5 className="mt-3 text-xs font-medium text-fg-muted">Source files</h5>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {node.citations.map((citation, index) => (
                    <button
                      key={`${citation.path}:${citation.startLine}:${index}`}
                      disabled={stale}
                      onClick={() => onOpen(citation.path, citation.startLine, citation.endLine)}
                      className="break-all text-left font-mono text-xs text-accent-text hover:underline disabled:cursor-not-allowed disabled:text-fg-muted disabled:no-underline"
                    >
                      {citation.path}:{citation.startLine}{citation.endLine !== citation.startLine ? `-${citation.endLine}` : ""}
                    </button>
                  ))}
                </div>
              </section>
              <section aria-label="Architecture connections">
                <h4 className="text-dense font-medium">Connections</h4>
                {diagram.edges.length ? (
                  <ul className="mt-2 space-y-2">
                    {diagram.edges.map((edge, index) => {
                      const from = diagram.nodes.find((item) => item.id === edge.from);
                      const to = diagram.nodes.find((item) => item.id === edge.to);
                      return (
                        <li key={`${edge.from}:${edge.to}:${index}`} className="text-xs leading-5 text-fg-secondary">
                          <span>{from?.label} → {to?.label}{edge.label ? ` · ${edge.label}` : ""}</span>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                            {edge.citations.map((citation, citationIndex) => (
                              <button
                                key={`${citation.path}:${citation.startLine}:${citationIndex}`}
                                disabled={stale}
                                onClick={() => onOpen(citation.path, citation.startLine, citation.endLine)}
                                className="break-all text-left font-mono text-xs text-accent-text hover:underline disabled:cursor-not-allowed disabled:text-fg-muted disabled:no-underline"
                              >
                                {citation.path}:{citation.startLine}
                              </button>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="mt-2 text-xs text-fg-muted">No supported connections were found.</p>}
              </section>
            </div>
          )}

          <ReferenceDialog title="Mermaid source">
            <pre className="mt-3 overflow-auto whitespace-pre rounded-md border border-border-subtle bg-surface p-3 font-mono text-xs leading-5 text-fg-secondary">{syntax(mermaid(diagram))}</pre>
          </ReferenceDialog>
          <p className="mt-3 text-xs leading-5 text-fg-muted">
            AI-generated · verify relationships in source.
          </p>
        </div>
      )}
      {explanations.length > 0 && (
        <section aria-label="Architecture explanation" className="mt-5 border-t border-border-subtle pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-medium">Explanation</h3>
            {loading && <span className="text-xs text-fg-muted">Streaming cited explanation</span>}
          </div>
          <ol className="mt-3 space-y-3">
            {explanations.map((claim, index) => (
              <li key={`${claim.text}:${index}`} className="text-dense leading-5 text-fg-secondary">
                <p>{claim.text}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {claim.citations.map((citation, citationIndex) => (
                    <button
                      key={`${citation.path}:${citation.startLine}:${citationIndex}`}
                      disabled={stale}
                      onClick={() => onOpen(citation.path, citation.startLine, citation.endLine)}
                      className="break-all text-left font-mono text-xs text-accent-text hover:underline disabled:cursor-not-allowed disabled:text-fg-muted disabled:no-underline"
                    >
                      {citation.path}:{citation.startLine}{citation.endLine !== citation.startLine ? `-${citation.endLine}` : ""}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

    </section>
  );
}
