export interface SearchDocument {
  path: string;
  content: string;
  startLine?: number;
}
export interface SearchResult {
  path: string;
  line: number;
  snippet: string;
  matchedTerms: string[];
  score: number;
  reason?: string;
}

export function tokenize(input: string): string[] {
  return (
    input
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .replace(/([a-z\d])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .match(/[a-z\d]+/g) ?? []
  );
}

const stopWords = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "how",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "to",
  "was",
  "what",
  "where",
  "which",
  "with",
]);
export function queryTerms(query: string): string[] {
  const all = [...new Set(tokenize(query))];
  const meaningful = all.filter((term) => !stopWords.has(term));
  return (meaningful.length ? meaningful : all).slice(0, 20);
}

/** Lexical BM25 ranking with an explicit path boost. No model or embeddings are implied. */
export function searchFiles(
  documents: SearchDocument[],
  query: string,
  limit = 20,
): SearchResult[] {
  const terms = queryTerms(query);
  if (!terms.length || !documents.length) return [];
  const indexed = documents.map((document) => {
    const tokens = tokenize(document.content);
    const counts = new Map<string, number>();
    for (const token of tokens)
      if (terms.includes(token))
        counts.set(token, (counts.get(token) ?? 0) + 1);
    return {
      document,
      counts,
      length: tokens.length,
      pathTokens: new Set(tokenize(document.path)),
    };
  });
  const averageLength =
    indexed.reduce((total, item) => total + item.length, 0) / indexed.length ||
    1;
  const frequencies = new Map(
    terms.map((term) => [
      term,
      indexed.filter(
        (item) => item.counts.has(term) || item.pathTokens.has(term),
      ).length,
    ]),
  );
  const ranked = indexed
    .flatMap(({ document, counts, length, pathTokens }) => {
      let score = 0;
      const matchedTerms: string[] = [];
      for (const term of terms) {
        const frequency = counts.get(term) ?? 0;
        const inPath = pathTokens.has(term);
        if (!frequency && !inPath) continue;
        matchedTerms.push(term);
        const documentFrequency = frequencies.get(term) ?? 0;
        const idf = Math.log(
          1 +
            (indexed.length - documentFrequency + 0.5) /
              (documentFrequency + 0.5),
        );
        if (frequency)
          score +=
            (idf * (frequency * 2.2)) /
            (frequency + 1.2 * (0.25 + (0.75 * length) / averageLength));
        if (inPath) score += idf * 1.5;
      }
      if (!score) return [];
      const lines = document.content.split(/\r?\n/);
      const index = lines.findIndex((line) =>
        tokenize(line).some((token) => terms.includes(token)),
      );
      const snippet = (lines[index < 0 ? 0 : index] ?? "").trim().slice(0, 240);
      return [
        {
          path: document.path,
          line: (document.startLine ?? 1) + (index < 0 ? 0 : index),
          snippet,
          matchedTerms,
          score,
        },
      ];
    })
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const seen = new Set<string>();
  return ranked
    .filter((result) => {
      const key = `${result.path}\0${result.line}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, Math.max(0, Math.min(limit, 100)));
}
