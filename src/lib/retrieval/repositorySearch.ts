import { chunkDocuments } from "@/lib/indexing/chunks";
import { extractSymbols } from "@/lib/indexing/symbols";
import {
  searchFiles,
  tokenize,
  queryTerms,
  type SearchDocument,
  type SearchResult,
} from "./search";

/** Combines lexical chunk ranking with declaration-name matches. */
export function searchRepository(
  files: SearchDocument[],
  query: string,
  limit = 20,
): SearchResult[] {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  const lexical = searchFiles(chunkDocuments(files), query, 100).map(
    (result) => ({
      ...result,
      reason: `Matched terms: ${result.matchedTerms.join(", ")}`,
    }),
  );
  const symbols = extractSymbols(files).symbols.flatMap((symbol) => {
    const nameTokens = new Set(tokenize(symbol.name));
    const matches = terms.filter((term) => nameTokens.has(term));
    if (!matches.length) return [];
    const isTest =
      /(?:^|\/)(?:tests?|__tests__|specs?)(?:\/|$)|\.(?:test|spec)\./i.test(
        symbol.path,
      );
    const score = 4 + (matches.length / terms.length) * 5 + (isTest ? 0 : 1);
    return [
      {
        path: symbol.path,
        line: symbol.line,
        snippet: `${symbol.kind} ${symbol.name}`,
        matchedTerms: matches,
        score,
        reason: `Heuristic symbol: ${symbol.name}`,
      },
    ];
  });
  const seen = new Set<string>();
  return [...lexical, ...symbols]
    .sort(
      (a, b) =>
        b.score - a.score || a.path.localeCompare(b.path) || a.line - b.line,
    )
    .filter((result) => {
      const key = `${result.path}\0${result.line}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, Math.max(0, Math.min(limit, 100)));
}
