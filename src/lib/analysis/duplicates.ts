import type { SourceFile } from "./facts";
export interface DuplicateBlock {
  path: string;
  line: number;
  otherPath: string;
  otherLine: number;
}
const supported =
  /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|c|cc|cpp|h|cs|rb|php|sh)$/i;
/** Approximate duplicate detection over normalized, nontrivial six-line windows. */
export function findDuplicateBlocks(files: SourceFile[]): {
  blocks: DuplicateBlock[];
  partial: boolean;
} {
  const first = new Map<string, { path: string; line: number }>();
  const lastByPair = new Map<string, number>();
  const blocks: DuplicateBlock[] = [];
  let scanned = 0;
  for (const file of files) {
    if (file.content === undefined || !supported.test(file.path)) continue;
    const lines = file.content.split(/\r?\n/).flatMap((text, index) => {
      const trimmed = text.trim().replace(/\s+/g, " ");
      return trimmed &&
        trimmed.length <= 300 &&
        !/^(?:\/\/|#|\*|\/\*)/.test(trimmed)
        ? [{ text: trimmed, line: index + 1 }]
        : [];
    });
    for (let index = 0; index + 6 <= lines.length; index += 3) {
      if (++scanned > 50_000) return { blocks, partial: true };
      const key = lines
        .slice(index, index + 6)
        .map((line) => line.text)
        .join("\n");
      if (key.length < 120 || key.length > 800) continue;
      const previous = first.get(key);
      if (!previous) {
        first.set(key, { path: file.path, line: lines[index]!.line });
        continue;
      }
      if (previous.path === file.path) continue;
      const pair = `${previous.path}\0${file.path}`;
      const line = lines[index]!.line;
      if (line - (lastByPair.get(pair) ?? -1000) < 20) continue;
      lastByPair.set(pair, line);
      blocks.push({
        path: file.path,
        line,
        otherPath: previous.path,
        otherLine: previous.line,
      });
      if (blocks.length >= 1000) return { blocks, partial: true };
    }
  }
  return { blocks, partial: false };
}
