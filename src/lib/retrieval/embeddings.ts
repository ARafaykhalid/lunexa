import { z } from "zod";
import { chunkSource } from "@/lib/indexing/chunks";
import { exclusionReason, sanitizeEnvironmentExample } from "@/lib/indexing/exclusions";
import type { SearchDocument } from "./search";

/** The caller supplies a provider; embeddings are held only for this invocation. */
export type Embed = (input: { texts: string[]; task: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT"; signal?: AbortSignal }) => Promise<unknown>;
const vectorSchema = z.array(z.number().finite()).min(1).max(3072);
const responseSchema = z.array(vectorSchema).max(64);

export async function rankWithEmbeddings(input: {
  files: SearchDocument[];
  query: string;
  enabled: boolean;
  isPrivate: boolean;
  privateConsent: boolean;
  embed: Embed;
  signal?: AbortSignal;
}): Promise<{ path: string; line: number; score: number; snippet: string }[]> {
  if (!input.enabled) throw new Error("EMBEDDINGS_NOT_ENABLED");
  if (input.isPrivate && !input.privateConsent) throw new Error("CONSENT_REQUIRED");
  const query = z.string().trim().min(1).max(2000).parse(input.query);
  const chunks: SearchDocument[] = [];
  for (const file of input.files) {
    if (chunks.length >= 64) break;
    const size = new TextEncoder().encode(file.content).byteLength;
    if (exclusionReason(file.path, size) !== null || file.content.includes("\0")) continue;
    chunks.push(...chunkSource(file.path, sanitizeEnvironmentExample(file.path, file.content)).slice(0, Math.min(4, 64 - chunks.length)));
  }
  if (!chunks.length) return [];
  input.signal?.throwIfAborted();
  const queries = responseSchema.parse(await input.embed({ texts: [query], task: "RETRIEVAL_QUERY", signal: input.signal }));
  input.signal?.throwIfAborted();
  const documents = responseSchema.parse(await input.embed({ texts: chunks.map((chunk) => chunk.content), task: "RETRIEVAL_DOCUMENT", signal: input.signal }));
  input.signal?.throwIfAborted();
  const vector = queries[0];
  if (queries.length !== 1 || !vector || documents.length !== chunks.length || documents.some((item) => item.length !== vector.length))
    throw new Error("INVALID_EMBEDDINGS");
  const norm = (values: number[]) => Math.hypot(...values);
  const queryNorm = norm(vector);
  if (!Number.isFinite(queryNorm) || queryNorm === 0) throw new Error("INVALID_EMBEDDINGS");
  return chunks.map((chunk, index) => {
    const other = documents[index]!;
    const otherNorm = norm(other);
    if (!Number.isFinite(otherNorm) || otherNorm === 0) throw new Error("INVALID_EMBEDDINGS");
    const score = vector.reduce((sum, value, i) => sum + (value / queryNorm) * (other[i]! / otherNorm), 0);
    if (!Number.isFinite(score)) throw new Error("INVALID_EMBEDDINGS");
    return { path: chunk.path, line: chunk.startLine ?? 1, score, snippet: chunk.content.split(/\r?\n/).find((line) => line.trim())?.slice(0, 240) ?? "" };
  }).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path) || a.line - b.line);
}
