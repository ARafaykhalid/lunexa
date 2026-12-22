import "server-only";
import { entries } from "tar";
import {
  decodeText,
  exclusionReason,
  sanitizeEnvironmentExample,
} from "./exclusions";

export interface IndexedFile {
  path: string;
  size: number;
  content?: string;
  excluded?: string;
}
export interface ArchiveResult {
  files: IndexedFile[];
  partial: boolean;
  warnings: string[];
}
const maxFiles = 20_000;
const maxText = 12 * 1024 * 1024;
const maxArchiveBytes = 50 * 1024 * 1024;
const maxDeclaredBytes = 100 * 1024 * 1024;

/** Stream an archive without writing archive paths to disk or retaining excluded content. */
export async function readRepositoryArchive(
  source: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
  onProgress?: (progress: { bytes: number; files: number }) => void,
): Promise<ArchiveResult> {
  let compressedBytes = 0;
  const bounded = source.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        signal?.throwIfAborted();
        compressedBytes += chunk.byteLength;
        onProgress?.({ bytes: compressedBytes, files: files.length });
        if (compressedBytes > maxArchiveBytes)
          throw new Error("Archive download exceeded the 50 MB limit.");
        controller.enqueue(chunk);
      },
    }),
  );
  const files: IndexedFile[] = [];
  let textBytes = 0;
  let declaredBytes = 0;
  let entryCount = 0;
  let archiveRoot: string | undefined;
  let partial = false;
  const record = (file: IndexedFile) => {
    files.push(file);
    onProgress?.({ bytes: compressedBytes, files: files.length });
  };
  const warnings = new Set<string>();
  const seen = new Set<string>();
  for await (const entry of entries(bounded, { maxMetaEntrySize: 64 * 1024 })) {
    signal?.throwIfAborted();
    if (++entryCount > 40_000) {
      partial = true;
      warnings.add(
        "Archive entry limit reached; some files were not processed.",
      );
      break;
    }
    if (entry.type !== "File") continue; // Never follow symlinks, hard links or special entries.
    const slash = entry.path.indexOf("/");
    const root = slash < 0 ? "" : entry.path.slice(0, slash);
    const path = slash < 0 ? "" : entry.path.slice(slash + 1);
    if (!path) continue;
    if (
      !root ||
      root === "." ||
      root === ".." ||
      root.length > 255 ||
      /[\x00-\x1f\x7f\\]/.test(root) ||
      (archiveRoot && archiveRoot !== root)
    ) {
      partial = true;
      warnings.add("Unsafe archive paths were skipped.");
      continue;
    }
    archiveRoot ??= root;
    if (files.length >= maxFiles) {
      partial = true;
      warnings.add("File limit reached; some files were not processed.");
      break;
    }
    if (!Number.isSafeInteger(entry.size) || entry.size < 0)
      throw new Error("Archive contained an invalid file size.");
    declaredBytes += entry.size;
    if (declaredBytes > maxDeclaredBytes) {
      partial = true;
      warnings.add(
        "Archive size limit reached; some files were not processed.",
      );
      break;
    }
    const excluded = exclusionReason(path, entry.size);
    if (excluded === "unsafe path") {
      partial = true;
      warnings.add("Unsafe archive paths were skipped.");
      continue;
    }
    if (seen.has(path)) {
      partial = true;
      warnings.add("Duplicate archive paths were skipped.");
      continue;
    }
    seen.add(path);
    if (excluded) {
      record({ path, size: entry.size, excluded });
      continue;
    }
    if (textBytes + entry.size > maxText) {
      record({ path, size: entry.size, excluded: "text budget reached" });
      partial = true;
      warnings.add("Text budget reached; some files were not analyzed.");
      continue;
    }
    const bytes = await entry.bytes();
    const content = decodeText(bytes);
    if (content === null) {
      record({ path, size: entry.size, excluded: "binary or invalid UTF-8" });
      continue;
    }
    textBytes += bytes.byteLength;
    record({
      path,
      size: entry.size,
      content: sanitizeEnvironmentExample(path, content),
    });
  }
  return { files, partial, warnings: [...warnings] };
}
