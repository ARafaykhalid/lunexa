"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button, Input } from "@/components/ui";
import { savedAnswerSchema } from "@/schemas/ai/conversation";
import { Viewer } from "./gitdiagram/viewer";
import { layoutDiagram } from "@/lib/analysis/diagramLayout";
import { FileTree, type FileEntry } from "./fileTree";
import { SourceCode } from "./sourceCode";

type PreviewFile = FileEntry & { content?: string };

export function PreviewExplorer({ name, files, partial, aiConfigured, edges = [] }: { name: string; files: PreviewFile[]; partial: boolean; aiConfigured: boolean; edges?: { from: string; to: string; line: number }[] }) {
  const [selected, setSelected] = useState(files[0]?.path ?? "");
  const [line, setLine] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<z.infer<typeof savedAnswerSchema> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!aiConfigured || busy) return;
    const controller = new AbortController();
    active.current = controller; setBusy(true); setError(""); setAnswer(null);
    try {
      const response = await fetch("/api/preview/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }), signal: controller.signal });
      const value: unknown = await response.json();
      const parsed = z.object({ answer: savedAnswerSchema }).safeParse(value);
      if (!response.ok || !parsed.success) {
        const failure = z.object({ error: z.object({ message: z.string().max(500) }) }).safeParse(value);
        throw new Error(failure.success ? failure.data.error.message : "Could not answer from the preview.");
      }
      setAnswer(parsed.data.answer);
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not answer from the preview."); }
    finally { if (!controller.signal.aborted) { setBusy(false); active.current = null; } }
  }
  const links = edges.slice(0,12).map(({from,to,line})=>({from,to,label:"imports",citations:[{path:from,startLine:line,endLine:line}]}));
  const nodes = [...new Set(links.flatMap(edge=>[edge.from,edge.to]))].map(path=>({
    id:path,label:path.split("/").pop() ?? path,description:path,citations:[{path,startLine:1,endLine:1}]
  }));
  const file = files.find((entry) => entry.path === selected);
  return <section aria-labelledby="preview-heading" className="border-t border-border-subtle py-8">
    <h2 id="preview-heading" className="text-base font-semibold">Repository preview</h2>
    <p className="mt-2 text-dense text-fg-secondary">Explore files from the public GitHub repository <a className="text-accent-text underline" href="https://github.com/sindresorhus/escape-string-regexp">{name}</a>.{partial && " Some files are omitted from this preview."}</p>
    {links.length>0 && <div className="mt-4" aria-label="Local import graph">
      <Viewer layout={layoutDiagram({nodes,edges:links})} edges={links}
        link={path=>`https://github.com/sindresorhus/escape-string-regexp/blob/main/${path.split("/").map(encodeURIComponent).join("/")}`} />
    </div>}
    <div className="mt-4 grid max-h-96 overflow-hidden rounded-md border border-border-subtle sm:grid-cols-[14rem_1fr]">
      <div className="max-h-48 overflow-auto border-b border-border-subtle px-2 sm:max-h-96 sm:border-r sm:border-b-0"><FileTree files={files} selected={selected} onOpen={(path) => { setSelected(path); setLine(null); }} /></div>
      <div className="flex min-h-40 min-w-0 flex-col overflow-auto"><p role="status" aria-atomic="true" className="border-b border-border-subtle px-4 py-2 text-xs text-fg-secondary">{file?.path}{line !== null && ` · line ${line}`}</p>{file?.content !== undefined && <SourceCode content={file.content} line={line} endLine={null} />}</div>
    </div>
    <h3 className="mt-5 text-sm font-medium">Source relationships</h3>
    <p className="mt-1 text-xs text-fg-secondary">Import relationships inferred from the preview files; this is a partial architecture graph.</p>

    {edges.length ? <ul className="mt-2 space-y-1">{edges.map((edge) => <li key={`${edge.from}:${edge.line}:${edge.to}`}><button className="text-left font-mono text-xs text-accent-text underline" onClick={() => { setSelected(edge.from); setLine(edge.line); }}>{edge.from}:{edge.line} → {edge.to}</button></li>)}</ul> : <p className="mt-2 text-xs text-fg-muted">No local import relationships were detected.</p>}
    <form onSubmit={ask} className="mt-6"><label htmlFor="preview-question" className="text-sm font-medium">Ask about this public preview</label><p id="preview-question-help" className="mt-1 text-xs text-fg-secondary">{aiConfigured ? "Your question and relevant public source excerpts are sent to Gemini when you submit." : "The assistant is unavailable because Gemini is not configured on this server."}</p><div className="mt-2 flex gap-2"><Input id="preview-question" aria-describedby={error ? "preview-question-help preview-question-error" : "preview-question-help"} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} required placeholder="What does this package do?" disabled={!aiConfigured} /><Button type="submit" loading={busy} disabled={!aiConfigured}>Ask</Button></div></form>
    {error && <p id="preview-question-error" role="alert" className="mt-2 text-dense text-danger">{error}</p>}
    <div aria-live="polite" aria-atomic="true">{answer && <div className="mt-3 space-y-3 text-dense text-fg-secondary"><p className="text-xs">AI-generated; source references identify supplied lines but do not prove a claim.</p>{answer.claims.map((claim, index) => <div key={index}><p>{claim.text}</p>{claim.citations.map((citation, i) => <button key={i} className="mr-3 text-left font-mono text-xs text-accent-text underline" onClick={() => { setSelected(citation.path); setLine(citation.startLine); }}>{citation.path}:{citation.startLine}</button>)}</div>)}{answer.uncertainty && <p>{answer.uncertainty}</p>}</div>}</div>
  </section>;
}
