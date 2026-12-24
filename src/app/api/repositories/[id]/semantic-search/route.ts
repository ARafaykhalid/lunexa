import { z } from "zod";
import { getEnv } from "@/lib/env";
import { geminiEmbed } from "@/lib/gemini/embeddings";
import { rankWithEmbeddings } from "@/lib/retrieval/embeddings";
import { searchRepository } from "@/lib/retrieval/repositorySearch";
import { sameOrigin } from "@/lib/security/origin";
import { createAiRateLimiter } from "@/lib/security/aiRateLimit";
import { clientRateLimitAddress } from "@/lib/security/clientAddress";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { repositorySchema } from "@/schemas/repository";

const bodySchema = z.object({ query: z.string().trim().min(1).max(200), path: z.string().trim().max(200), consent: z.literal(true) }).strict();
const shared = globalThis as typeof globalThis & { lunexaSemanticLimit?: ReturnType<typeof createAiRateLimiter> };
const rateLimited = (shared.lunexaSemanticLimit ??= createAiRateLimiter());
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403 });
  return withRepositoryRead(request, async (storage, scope) => {
    const { id } = await params;
    if (!/^\d{1,20}$/.test(id)) return Response.json({ error: { code: "INVALID_ID", message: "Invalid repository ID." } }, { status: 400 });
    let raw: unknown;
    try {
      const length = Number(request.headers.get("content-length") ?? "0");
      if (!Number.isFinite(length) || length < 0 || length > 4096 || !request.body) throw new Error();
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = []; let size = 0;
      try { for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 4096) { await reader.cancel(); throw new Error(); } chunks.push(value); } } finally { reader.releaseLock(); }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      raw = JSON.parse(new TextDecoder().decode(bytes));
    } catch { raw = null; }
    const input = bodySchema.safeParse(raw);
    if (!input.success) return Response.json({ error: { code: "INVALID_BODY", message: "Enter a query and consent to Gemini processing." } }, { status: 400 });
    try {
      const repository = repositorySchema.safeParse(await storage.get<unknown>("repos", id));
      if (!repository.success) return Response.json({ error: { code: "NOT_FOUND", message: "Repository not found." } }, { status: 404 });
      const files = repository.data.files.flatMap((file) => file.content === undefined || !file.path.toLowerCase().includes(input.data.path.toLowerCase()) ? [] : [{ path: file.path, content: file.content }]);
      const lexical = searchRepository(files, input.data.query);
      const key = getEnv().geminiKey;
      const fallback = (message: string) => Response.json({ results: lexical, semanticUsed: false, message }, { headers: { "Cache-Control": "no-store" } });
      if (!key) return fallback("Gemini is not configured; showing text matches.");
      if (rateLimited(`ip:${clientRateLimitAddress(request)}`, scope ? 100 : 10) || (scope && rateLimited(`workspace:${scope}`, 10)))
        return fallback("AI search is temporarily rate-limited; showing text matches.");
      const byPath = new Map(files.map((file) => [file.path, file]));
      const selected = lexical.map((result) => byPath.get(result.path)).filter((file): file is (typeof files)[number] => Boolean(file));
      const candidates = [...new Map(selected.map((file) => [file.path, file])).values()].slice(0, 8);
      for (let i = 0; i < 8 && files.length; i++) {
        const file = files[Math.floor(i * (files.length - 1) / 7)]!;
        if (!candidates.some((candidate) => candidate.path === file.path)) candidates.push(file);
      }
      try {
        const ranked = await rankWithEmbeddings({ files: candidates, query: input.data.query, enabled: true, isPrivate: repository.data.isPrivate, privateConsent: input.data.consent, embed: geminiEmbed(key), signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]) });
        const semantic = ranked.map((result) => ({ ...result, matchedTerms: [], reason: "AI similarity in sampled source" }));
        const seen = new Set(semantic.map((result) => `${result.path}\0${result.line}`));
        const results = [...semantic, ...lexical.filter((result) => !seen.has(`${result.path}\0${result.line}`))].slice(0, 20);
        return Response.json({ results, semanticUsed: true, message: "AI search sampled up to 16 files; text matches are also included." }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        if (request.signal.aborted) throw new Error("ABORTED");
        return fallback("AI search was unavailable; showing text matches.");
      }
    } catch { return Response.json({ error: { code: "SEARCH_ERROR", message: "Could not search this repository." } }, { status: 500 }); }
  });
}
