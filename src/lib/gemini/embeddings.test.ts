import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ embed: vi.fn() }));
vi.mock("@google/genai", () => ({ GoogleGenAI: class { models = { embedContent: mocks.embed }; } }));
import { geminiEmbed } from "./embeddings";
it("uses the documented embedding model with the requested retrieval task", async () => {
  mocks.embed.mockResolvedValue({ embeddings: [{ values: [1, 0] }] });
  const signal = new AbortController().signal;
  expect(await geminiEmbed("synthetic")({ texts: ["sample"], task: "RETRIEVAL_QUERY", signal })).toEqual([[1, 0]]);
  expect(mocks.embed).toHaveBeenCalledWith(expect.objectContaining({ model: "gemini-embedding-001", contents: ["sample"], config: expect.objectContaining({ taskType: "RETRIEVAL_QUERY", abortSignal: signal }) }));
});
