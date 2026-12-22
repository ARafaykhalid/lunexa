import type { SearchDocument } from "@/lib/retrieval/search";

/** Line-addressable text windows, bounded to 1,200 characters with 10% overlap. */
export function chunkSource(path: string, content: string): SearchDocument[] {
  if (!content) return [];
  const newlineOffsets: number[] = [];
  for (let index = 0; index < content.length; index++)
    if (content[index] === "\n") newlineOffsets.push(index);
  function lineAt(offset: number): number {
    let low = 0;
    let high = newlineOffsets.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (newlineOffsets[middle]! < offset) low = middle + 1;
      else high = middle;
    }
    return low + 1;
  }
  const chunks: SearchDocument[] = [];
  for (let start = 0; start < content.length; ) {
    let end = Math.min(content.length, start + 1200);
    if (end < content.length) {
      const boundary = content.lastIndexOf("\n", end - 1);
      if (boundary >= start + 600) end = boundary + 1;
    }
    chunks.push({
      path,
      content: content.slice(start, end),
      startLine: lineAt(start),
    });
    if (end === content.length) break;
    start = Math.max(start + 1, end - 120);
  }
  return chunks;
}
export function chunkDocuments(files: SearchDocument[]): SearchDocument[] {
  return files.flatMap((file) => chunkSource(file.path, file.content));
}
