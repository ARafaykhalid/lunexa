import type { SourceFile } from "@/lib/analysis/facts";

export interface SourceSymbol {
  path: string;
  line: number;
  name: string;
  kind: string;
}
const patterns: { extensions: RegExp; expression: RegExp }[] = [
  {
    extensions: /\.(?:[cm]?[jt]sx?)$/i,
    expression:
      /^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(function|class|interface|type|enum|const|let)\s+([A-Za-z_$][\w$]*)/,
  },
  {
    extensions: /\.py$/i,
    expression: /^\s*(?:async\s+)?(def|class)\s+([A-Za-z_]\w*)/,
  },
  {
    extensions: /\.go$/i,
    expression: /^\s*(func|type)\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/,
  },
  {
    extensions: /\.rs$/i,
    expression:
      /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(fn|struct|enum|trait|type)\s+([A-Za-z_]\w*)/,
  },
  {
    extensions: /\.(?:java|kt|c|cc|cpp|h|cs)$/i,
    expression:
      /^\s*(?:(?:public|private|protected|internal|static|abstract|final|sealed|open)\s+)*(class|interface|enum|struct)\s+([A-Za-z_]\w*)/,
  },
  {
    extensions: /\.rb$/i,
    expression: /^\s*(def|class|module)\s+([A-Za-z_]\w*[!?=]?)/,
  },
  {
    extensions: /\.php$/i,
    expression:
      /^\s*(?:(?:public|protected|private|static|abstract|final)\s+)*(function|class|interface|trait)\s+([A-Za-z_]\w*)/,
  },
  { extensions: /\.sh$/i, expression: /^\s*(function)\s+([A-Za-z_]\w*)/ },
];
/** Text patterns, not a parser: callers must label the results as heuristic. */
export function extractSymbols(
  files: SourceFile[],
  max = 100_000,
): { symbols: SourceSymbol[]; partial: boolean } {
  const symbols: SourceSymbol[] = [];
  for (const file of files) {
    if (file.content === undefined) continue;
    const pattern = patterns.find((item) => item.extensions.test(file.path));
    if (!pattern) continue;
    const lines = file.content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      const match = pattern.expression.exec(lines[index]!);
      if (!match) continue;
      if (symbols.length >= max) return { symbols, partial: true };
      symbols.push({
        path: file.path,
        line: index + 1,
        kind: match[1]!,
        name: match[2]!,
      });
    }
  }
  return { symbols, partial: false };
}
