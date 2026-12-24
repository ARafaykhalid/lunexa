import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { browserMode } from "@/lib/browserMode";
import { getEnv } from "@/lib/env";
import { answerQuestion } from "@/lib/gemini/answer";
import { publicPreviewRepository } from "@/lib/preview/publicRepository";
import { createAiRateLimiter } from "@/lib/security/aiRateLimit";
import { clientRateLimitAddress } from "@/lib/security/clientAddress";
import { sameOrigin } from "@/lib/security/origin";

const shared = globalThis as typeof globalThis & { lunexaPreviewRate?: ReturnType<typeof createAiRateLimiter> };
const limited = (shared.lunexaPreviewRate ??= createAiRateLimiter());
const schema = z.object({ question: z.string().trim().min(1).max(500) }).strict();
async function readBody(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length < 0 || length > 4096 || !request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 4096) { await reader.cancel(); throw new Error(); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function POST(request: Request) {
  if (browserMode() === "unavailable") return Response.json({ error: { code: "NOT_READY", message: "The workspace is unavailable." } }, { status: 503 });
  if (!sameOrigin(request)) return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403 });
  let body: unknown;
  try { body = await readBody(request); } catch { body = null; }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: { code: "INVALID_BODY", message: "Enter a question of up to 500 characters." } }, { status: 400 });
  const env = getEnv();
  if (!env.geminiKey) return Response.json({ error: { code: "AI_NOT_CONFIGURED", message: "Preview questions require a server-side Gemini key." } }, { status: 503 });
  if (limited(clientRateLimitAddress(request), 5)) return Response.json({ error: { code: "AI_RATE_LIMITED", message: "Too many preview questions. Try again in a minute." } }, { status: 429, headers: { "Retry-After": "60" } });
  try {
    const repo = await publicPreviewRepository();
    const client = new GoogleGenAI({ apiKey: env.geminiKey });
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]);
    const answer = await answerQuestion(repo.files, parsed.data.question, async ({ system, prompt, schema: outputSchema, signal: modelSignal }) => {
      const response = await client.models.generateContent({ model: env.geminiModel, contents: prompt, config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: outputSchema, maxOutputTokens: 4096, abortSignal: modelSignal } });
      return response.text ?? "";
    }, signal);
    return Response.json({ answer }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "PREVIEW_UNAVAILABLE", message: "Could not answer from the public preview. Try again later." } }, { status: 503 });
  }
}
