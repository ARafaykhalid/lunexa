import "server-only";
import { GoogleGenAI } from "@google/genai";
import type { Embed } from "@/lib/retrieval/embeddings";

/** Gemini embedding 1 uses retrieval task types; vectors stay in request memory. */
export function geminiEmbed(apiKey: string): Embed {
  const client = new GoogleGenAI({ apiKey });
  return async ({ texts, task, signal }) => {
    const response = await client.models.embedContent({
      model: "gemini-embedding-001", contents: texts,
      config: { taskType: task, outputDimensionality: 768, abortSignal: signal },
    });
    return response.embeddings?.map((embedding) => embedding.values);
  };
}
