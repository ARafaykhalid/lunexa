"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Library, FileText } from "lucide-react";
import { Button, Checkbox, Input, Select } from "@/components/ui";
import { saveBrowserArtifact, deleteBrowserArtifact } from "@/lib/browser/repositoryStore";
import { BrowserRecoveryError, withBrowserMutation } from "@/lib/browser/mutationLease";
import { MarkdownPreview } from "./markdownPreview";
import {
  documentSchema,
  documentScope,
  type GeneratedDocument,
} from "@/schemas/ai/document";
const detailSchema = z.object({ document: documentSchema, stale: z.boolean() });
const listSchema = z.object({
  documents: z.array(
    z.object({
      id: z.uuid(),
      scope: documentScope,
      path: z.string().optional(),
      symbol: z.string().optional(),
      createdAt: z.iso.datetime(),
      stale: z.boolean(),
    }),
  ),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
const scopes = [
  { value: "repository", label: "Repository overview" },
  { value: "installation", label: "Installation and setup" },
  { value: "architecture", label: "Architecture" },
  { value: "file", label: "Specific file or module" },
  { value: "endpoint", label: "API endpoint" },
  { value: "symbol", label: "Function or class" },
];
type Summary = z.infer<typeof listSchema>["documents"][number];
export function Documentation({
  repoId,
  isPrivate,
  onOpen,
  browserOwner,
}: {
  repoId: string;
  isPrivate: boolean;
  onOpen: (path: string, line: number, endLine?: number) => void;
  browserOwner?: string;
}) {
  const [scope, setScope] =
    useState<z.infer<typeof documentScope>>("repository");
  const [path, setPath] = useState("");
  const [symbol, setSymbol] = useState("");
  const [consent, setConsent] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [document, setDocument] = useState<GeneratedDocument | null>(null);
  const [history, setHistory] = useState<Summary[]>([]);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  const ownerHeaders = browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined;
  async function refreshHistory(signal?: AbortSignal) {
    const response = await fetch(
      `/api/repositories/${encodeURIComponent(repoId)}/documents`,
      { signal, headers: ownerHeaders },
    );
    const parsed = listSchema.safeParse(await response.json());
    if (!response.ok || !parsed.success) throw new Error();
    setHistory(parsed.data.documents);
  }
  useEffect(() => {
    const status = new AbortController();
    void fetch("/api/ai/status", { signal: status.signal })
      .then((response) => response.json())
      .then((data: unknown) => {
        const parsed = z.object({ configured: z.boolean() }).safeParse(data);
        setConfigured(parsed.success && parsed.data.configured);
      })
      .catch(() => {
        if (!status.signal.aborted) setConfigured(false);
      });
    void fetch(`/api/repositories/${encodeURIComponent(repoId)}/documents`, {
      signal: status.signal,
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
    })
      .then(async (response) => {
        const parsed = listSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setHistory(parsed.data.documents);
      })
      .catch(() => {
        if (!status.signal.aborted)
          setMessage("Could not load document history.");
      });
    return () => {
      status.abort();
      controller.current?.abort();
    };
  }, [repoId, browserOwner]);
  async function generate() {
    if ((scope === "file" || scope === "endpoint" || scope === "symbol") && !path.trim()) {
      setMessage(scope === "endpoint" ? "Enter the exact API route file path." : scope === "symbol" ? "Enter the exact symbol source file path." : "Enter a file or module path.");
      return;
    }
    if (scope === "symbol" && !symbol.trim()) { setMessage("Enter a function or class name."); return; }
    setBusy(true);
    setMessage("");
    const request = new AbortController();
    controller.current = request;
    try {
      await withBrowserMutation(browserOwner, repoId, request.signal, async (leaseHeaders, leaseSignal) => {
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/documents`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...leaseHeaders },
          body: JSON.stringify({
            scope,
            path: scope === "file" || scope === "endpoint" || scope === "symbol" ? path.trim() : undefined,
            symbol: scope === "symbol" ? symbol.trim() : undefined,
            consent,
          }),
          signal: leaseSignal,
        },
      );
      const data: unknown = await response.json();
      if (!response.ok) {
        setMessage(
          errorSchema.safeParse(data).data?.error.message ??
            "Could not generate documentation.",
        );
        return;
      }
      const parsed = detailSchema.safeParse(data);
      if (!parsed.success || parsed.data.document.repoId !== repoId) throw new Error();
      setDocument(parsed.data.document);
      setStale(parsed.data.stale);
      if (browserOwner) {
        try { await saveBrowserArtifact(browserOwner, { kind: "document", value: parsed.data.document }); }
        catch { throw new Error("The draft could not be saved in browser storage. Copy it before leaving this page."); }
      }
      });
      await refreshHistory(request.signal);
    } catch (error) {
      if (!request.signal.aborted || error instanceof BrowserRecoveryError)
        setMessage(error instanceof Error && browserOwner ? error.message : "Could not generate documentation. Try again.");
    } finally {
      if (controller.current === request) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  async function openDocument(id: string) {
    setMessage("");
    if (id === "__new__") {
      setDocument(null);
      setStale(false);
      return;
    }
    try {
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/documents/${encodeURIComponent(id)}`,
        { headers: ownerHeaders },
      );
      const parsed = detailSchema.safeParse(await response.json());
      if (!response.ok || !parsed.success) throw new Error();
      setDocument(parsed.data.document);
      setStale(parsed.data.stale);
      setScope(parsed.data.document.scope);
      setPath(parsed.data.document.path ?? "");
      setSymbol(parsed.data.document.symbol ?? "");
    } catch {
      setMessage("Could not load this document.");
    }
  }
  async function remove() {
    if (!document || !window.confirm("Delete this saved document?")) return;
    try {
      await withBrowserMutation(browserOwner, repoId, undefined, async (leaseHeaders, leaseSignal) => {
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/documents/${encodeURIComponent(document.id)}`,
        { method: "DELETE", headers: leaseHeaders, signal: leaseSignal },
      );
      if (!response.ok) throw new Error();
      if (browserOwner) await deleteBrowserArtifact(browserOwner, repoId, "document", document.id);
      });
      setDocument(null);
      setStale(false);
      await refreshHistory();
      setMessage("Document deleted.");
    } catch (error) {
      setMessage(error instanceof Error && browserOwner ? error.message : "Could not delete this document from storage. Try again.");
    }
  }
  function stop() {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
  }
  const escape = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safePath = (value: string) => escape(value.replace(/[\r\n`]/g, " "));
  const markdown = document
    ? [
        `# ${scopes.find((item) => item.value === document.scope)?.label ?? "Documentation"}`,
        "",
        ...(document.scope === "symbol" && document.symbol && document.path ? [`Symbol: \`${safePath(document.symbol)}\` in \`${safePath(document.path)}\``, ""] : []),
        "AI-generated draft. Source references identify files and lines but do not verify the claims.",
        ...(stale
          ? ["This draft was created for an older repository snapshot."]
          : []),
        "",
        ...document.answer.claims.flatMap((claim) => [
          escape(claim.text),
          "",
          `Sources: ${claim.citations.map((citation) => `\`${safePath(citation.path)}:${citation.startLine}-${citation.endLine}\``).join(", ")}`,
          "",
        ]),
        ...(document.answer.uncertainty
          ? [document.answer.uncertainty, ""]
          : []),
      ].join("\n")
    : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setMessage("Copied to clipboard.");
    } catch {
      setMessage("Could not copy. Select the draft and copy it manually.");
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([markdown], { type: "text/markdown;charset=utf-8" }),
    );
    const link = window.document.createElement("a");
    link.href = url;
    link.download = "lunexa-documentation.md";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="mx-auto h-full max-w-4xl overflow-auto px-5 py-7 lg:px-9 lg:py-10">
      
      <h1 className="display-title">Generate documentation</h1>
      <p className="mt-2 max-w-2xl text-dense leading-5 text-fg-secondary">
        Gemini drafts from selected source excerpts.
      </p>
      {configured === false && (
        <p role="status" className="mt-4 text-dense text-warning">
          Drafts unavailable · Gemini is not configured.
        </p>
      )}
      <div className="mt-6 max-w-2xl space-y-4 rounded-2xl bg-bg p-5">
        <p className="flex items-center gap-2 text-dense font-medium"><Library aria-hidden className="size-4 text-accent-text"/>Saved documents</p>
        <Select
          aria-label="Saved documents"
          value={document?.id ?? "__new__"}
          onValueChange={(id) => void openDocument(id)}
          disabled={busy}
          options={[
            { value: "__new__", label: "New document" },
            ...history.map((item) => ({
              value: item.id,
              label: `${scopes.find((scope) => scope.value === item.scope)?.label ?? item.scope}${item.path ? ` · ${item.path}` : ""}${item.symbol ? ` · ${item.symbol}` : ""} · ${item.createdAt.slice(0, 10)}${item.stale ? " · older snapshot" : ""}`,
            })),
          ]}
        />
        <p className="flex items-center gap-2 pt-2 text-dense font-medium"><FileText aria-hidden className="size-4 text-accent-text"/>Draft scope</p>
        <Select
          aria-label="Documentation scope"
          value={scope}
          onValueChange={(value) => {
            const parsed = documentScope.safeParse(value);
            if (parsed.success) setScope(parsed.data);
          }}
          options={scopes}
          disabled={busy}
        />
        {(scope === "file" || scope === "endpoint" || scope === "symbol") && (
          <Input
            value={path}
            onChange={(event) => setPath(event.target.value)}
            placeholder={scope === "endpoint" ? "app/api/example/route.ts" : scope === "symbol" ? "src/example.ts" : "Path or module name"}
            maxLength={500}
            aria-label={scope === "endpoint" ? "API route file path" : scope === "symbol" ? "Symbol source file path" : "File or module path"}
            disabled={busy}
          />
        )}
        {scope === "symbol" && <><Input value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder="Function or class name" maxLength={200} aria-label="Function or class name" disabled={busy} /><p className="text-xs text-fg-muted">Uses a heuristic declaration range of up to 45 lines from this exact file.</p></>}
        {isPrivate && (
          <Checkbox
            checked={consent}
            onCheckedChange={(checked) => setConsent(checked === true)}
            label="I consent to sending relevant private repository source to Gemini for this document."
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            disabled={configured !== true || (isPrivate && !consent)}
            loading={busy}
            onClick={() => void generate()}
          >
            Generate draft
          </Button>
          {busy && <Button onClick={stop}>Stop</Button>}
          <Button disabled={!document || busy} onClick={() => void copy()}>
            Copy
          </Button>
          <Button disabled={!document || busy} onClick={download}>
            Download .md
          </Button>
          {document && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => void remove()}
            >
              Delete
            </Button>
          )}
        </div>
      </div>
      {message && (
        <p role="status" className="mt-4 text-dense text-fg-secondary">
          {message}
        </p>
      )}
      {busy && (
        <p role="status" className="mt-4 text-dense text-fg-secondary">
          Finding source and preparing the draft…
        </p>
      )}
      {stale && (
        <p role="status" className="mt-4 text-xs text-warning">
          This document was created from an older snapshot; its links are
          disabled.
        </p>
      )}
      {document && (
        <>
          <MarkdownPreview markdown={markdown} />
          {!stale && (
            <div className="mt-4 flex flex-wrap gap-3">
              {document.answer.claims.flatMap((claim, index) =>
                claim.citations.map((citation, i) => (
                  <button
                    key={`${index}-${i}`}
                    onClick={() =>
                      onOpen(
                        citation.path,
                        citation.startLine,
                        citation.endLine,
                      )
                    }
                    className="break-all text-left font-mono text-xs text-accent-text hover:underline"
                  >
                    {citation.path}:{citation.startLine}
                  </button>
                )),
              )}
            </div>
          )}
          {document.answer.discardedCitations > 0 && (
            <p className="mt-3 text-xs text-warning">
              {document.answer.discardedCitations} source references could not
              be verified and were removed.
            </p>
          )}
        </>
      )}
    </div>
  );
}
