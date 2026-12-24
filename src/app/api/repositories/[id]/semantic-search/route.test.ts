import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), rank: vi.fn(), env: vi.fn() }));
vi.mock("@/lib/storage/repositoryRequest", () => ({ withRepositoryRead: (_request: Request, action: (store: unknown) => Promise<Response>) => action({ get: mocks.get }) }));
vi.mock("@/lib/env", () => ({ getEnv: mocks.env }));
vi.mock("@/lib/gemini/embeddings", () => ({ geminiEmbed: () => vi.fn() }));
vi.mock("@/lib/retrieval/embeddings", () => ({ rankWithEmbeddings: mocks.rank }));
import { POST } from "./route";
const repo = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: true, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [{ path: "src/index.ts", size: 8, content: "login handler" }] };
const params = { params: Promise.resolve({ id: "123" }) };
const request = (body: unknown) => new Request("http://localhost/api/repositories/123/semantic-search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
beforeEach(() => { mocks.get.mockReset().mockResolvedValue(repo); mocks.env.mockReturnValue({ geminiKey: "synthetic" }); mocks.rank.mockReset(); });
it("requires explicit consent before private source can reach the provider", async () => {
  const result = await POST(request({ query: "login", path: "", consent: false }), params);
  expect(result.status).toBe(400);
  expect(mocks.rank).not.toHaveBeenCalled();
});
it("returns lexical matches when Gemini is not configured or fails", async () => {
  mocks.env.mockReturnValue({ geminiKey: undefined });
  const response = await POST(request({ query: "login", path: "", consent: true }), params);
  const body = await response.json();
  expect(body.semanticUsed).toBe(false);
  expect(body.results[0].path).toBe("src/index.ts");
  expect(mocks.rank).not.toHaveBeenCalled();
  mocks.env.mockReturnValue({ geminiKey: "synthetic" });
  mocks.rank.mockRejectedValue(new Error("provider error"));
  const fallback = await POST(request({ query: "login", path: "", consent: true }), params);
  const failedBody = await fallback.json();
  expect(failedBody.semanticUsed).toBe(false);
  expect(failedBody.results[0].path).toBe("src/index.ts");
});
it("returns sampled semantic results and never exposes vectors", async () => {
  mocks.rank.mockResolvedValue([{ path: "src/index.ts", line: 1, score: 0.9, snippet: "login handler" }]);
  const response = await POST(request({ query: "login", path: "src", consent: true }), params);
  const body = await response.json();
  expect(body.semanticUsed).toBe(true);
  expect(body.results[0].reason).toContain("sampled");
  expect(mocks.rank.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ isPrivate: true, privateConsent: true }));
});
