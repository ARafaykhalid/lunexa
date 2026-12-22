"use client";

import { TechnologyIcon } from "./stack";
import { languageForFile } from "@/lib/analysis/languages";
import { syntax } from "@/components/ui";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button, Checkbox, Input, Select } from "@/components/ui";

const textResult = z.object({
  path: z.string(),
  line: z.number().int().positive(),
  snippet: z.string(),
  matchedTerms: z.array(z.string()),
  reason: z.string().optional(),
});
const textResponse = z.object({
  results: z.array(textResult),
  message: z.string().optional(),
});
const errorResponse = z.object({
  error: z.object({ message: z.string().max(1000) }),
});
const symbolResponse = z.object({
  symbols: z.array(
    z.object({
      path: z.string(),
      line: z.number().int().positive(),
      name: z.string(),
      kind: z.string(),
    }),
  ),
  partial: z.boolean(),
});
type Result = z.infer<typeof textResult>;
export function SourceSearch({
  repoId,
  onOpen,
  browserOwner,
  isPrivate = false,
}: {
  repoId: string;
  browserOwner?: string;
  isPrivate?: boolean;
  onOpen: (path: string, line: number) => void;
}) {
  const [mode, setMode] = useState<"text" | "symbols">("text");
  const [query, setQuery] = useState("");
  const [path, setPath] = useState("");
  const [kind, setKind] = useState("all");
  const [results, setResults] = useState<Result[] | null>(null);
  const [partial, setPartial] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [semantic, setSemantic] = useState(false);
  const [message, setMessage] = useState("");
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    setResults(null);
    setPartial(false);
    try {
      const endpoint =
        mode === "text" ? (semantic ? "semantic-search" : "search") : "symbols";
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/${endpoint}${mode === "text" && semantic ? "" : `?q=${encodeURIComponent(query)}&path=${encodeURIComponent(path)}${mode === "symbols" ? `&kind=${encodeURIComponent(kind)}` : ""}`}`,
        mode === "text" && semantic
          ? {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(browserOwner ? { "X-Lunexa-Owner": browserOwner } : {}),
              },
              body: JSON.stringify({ query, path, consent: true }),
            }
          : {
              headers: browserOwner
                ? { "X-Lunexa-Owner": browserOwner }
                : undefined,
            },
      );
      const data: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          errorResponse.safeParse(data).data?.error.message ??
            "Search failed. Please try again.",
        );
      if (mode === "text") {
        const parsed = textResponse.safeParse(data);
        if (!parsed.success) throw new Error();
        setResults(parsed.data.results);
        setMessage(parsed.data.message ?? "");
      } else {
        const parsed = symbolResponse.safeParse(data);
        if (!parsed.success) throw new Error();
        setResults(
          parsed.data.symbols.map((symbol) => ({
            path: symbol.path,
            line: symbol.line,
            snippet: `${symbol.kind} ${symbol.name}`,
            matchedTerms: [symbol.name],
          })),
        );
        setPartial(parsed.data.partial);
      }
    } catch (error) {
      setError(
        error instanceof Error && error.message
          ? error.message
          : "Search failed. Please try again.",
      );
    } finally {
      setLoading(false);
      if (mode === "text" && semantic) setSemantic(false);
    }
  }
  function chooseMode(next: "text" | "symbols") {
    setMode(next);
    setResults(null);
    setError("");
    setMessage("");
    setPartial(false);
  }
  return (
    <section
      aria-label="Search repository"
      className="flex h-full min-h-0 flex-col bg-surface"
    >
      <div className="max-h-[70%] overflow-auto border-b border-border-subtle p-3 lg:p-4">
        <h2 className="sr-only">Search source</h2>
        <div className="flex flex-wrap gap-1 rounded-lg bg-bg p-1">
          <Button
            size="sm"
            className="flex-1"
            variant={mode === "text" ? "secondary" : "ghost"}
            aria-pressed={mode === "text"}
            disabled={loading}
            onClick={() => chooseMode("text")}
          >
            Text
          </Button>
          <Button
            size="sm"
            className="flex-1"
            variant={mode === "symbols" ? "secondary" : "ghost"}
            aria-pressed={mode === "symbols"}
            disabled={loading}
            onClick={() => chooseMode("symbols")}
          >
            Symbols
          </Button>
        </div>
        <form onSubmit={search} className="mt-3 space-y-2">
          <div className="flex gap-2">
            <Input
              aria-label={mode === "text" ? "Search source" : "Search symbols"}
              placeholder={mode === "text" ? "Find a term…" : "Find a symbol…"}
              value={query}
              disabled={loading}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={200}
              required
            />
            <Button type="submit" loading={loading}>
              Search
            </Button>
          </div>
          <Input
            aria-label="Filter by file path"
            placeholder="Path or extension"
            value={path}
            disabled={loading}
            onChange={(event) => setPath(event.target.value)}
            maxLength={200}
          />
          {mode === "text" && (
            <div className="space-y-1">
              <Checkbox
                checked={semantic}
                onCheckedChange={setSemantic}
                disabled={loading}
                label={`Use Gemini AI search${isPrivate ? " for this private repository" : ""}`}
              />
              {semantic && (
                <p className="text-xs leading-5 text-fg-muted">
                  Gemini receives your query and sampled source. Charges may
                  apply.
                </p>
              )}
            </div>
          )}
          {mode === "symbols" && (
            <Select
              aria-label="Filter by symbol type"
              value={kind}
              onValueChange={setKind}
              disabled={loading}
              options={[
                { value: "all", label: "All symbol types" },
                { value: "function", label: "Functions" },
                { value: "class", label: "Classes and structs" },
                { value: "type", label: "Types and interfaces" },
                { value: "variable", label: "Variables" },
                { value: "module", label: "Modules" },
              ]}
            />
          )}
        </form>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {error && (
          <p role="alert" className="text-dense text-danger">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mb-3 text-xs text-fg-secondary">
            {message}
          </p>
        )}
        {results?.length === 0 && (
          <p className="text-dense text-fg-secondary">No matches found.</p>
        )}
        {results && results.length > 0 && (
          <ul className="space-y-1">
            {results.map((result, index) => (
              <li key={`${result.path}:${result.line}:${index}`}>
                <Button
                  variant="ghost"
                  onClick={() => onOpen(result.path, result.line)}
                  className="grid h-auto w-full min-w-0 grid-cols-1 whitespace-normal rounded-xl px-3 py-3 text-left hover:bg-surface-raised"
                >
                  <span className="flex items-center gap-2 break-all text-dense font-medium text-fg">
                    <TechnologyIcon small name={languageForFile(result.path)} />
                    {result.path}:{result.line}
                  </span>
                  <span className="mt-1 block min-w-0 truncate font-mono text-xs text-fg-secondary">
                    {result.snippet
                      ? syntax(result.snippet)
                      : "Matched file path"}
                  </span>
                  <span className="mt-1 block text-xs text-fg-muted">
                    {mode === "symbols"
                      ? "Heuristic symbol"
                      : (result.reason ??
                        `Matched: ${result.matchedTerms.join(", ")}`)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        {partial && (
          <p className="mt-3 text-xs text-warning">
            The symbol limit was reached; some declarations were omitted.
          </p>
        )}
      </div>
    </section>
  );
}
