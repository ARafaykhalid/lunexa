import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), generate: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.get, put: mocks.put } }));
vi.mock("@/lib/gemini/diagram", () => ({ generateDiagram: mocks.generate }));
import { GET, POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const request = (consent: boolean) =>
  new Request("http://localhost:3000/api/repositories/123/diagram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ consent }),
  });
beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.generate.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
});
afterEach(() => vi.unstubAllEnvs());
it("does not call the model for private source without consent", async () => {
  mocks.get.mockResolvedValue({
    id: "123",
    fullName: "owner/private",
    description: null,
    defaultBranch: "main",
    isPrivate: true,
    language: null,
    importedAt: new Date().toISOString(),
    partial: false,
    warnings: [],
    files: [],
  });
  const response = await POST(request(false), params);
  expect(response.status).toBe(403);
  expect((await response.json()).error.code).toBe("CONSENT_REQUIRED");
  expect(mocks.generate).not.toHaveBeenCalled();
});

it("saves and restores the source-backed diagram artifact", async () => {
  const importedAt = "2026-12-19T00:00:00.000Z";
  const repo = {
    id: "123",
    fullName: "owner/public",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: "TypeScript",
    importedAt,
    partial: false,
    warnings: [],
    files: [{ path: "src/api.ts", size: 10, content: "export function api() {}" }],
  };
  const diagram = {
    title: "Service",
    explanation: [{ text: "Requests enter through the API.", citations: [{ path: "src/api.ts", startLine: 1, endLine: 1 }] }],
    nodes: [{ id: "api", label: "API", description: "Accepts requests.", citations: [{ path: "src/api.ts", startLine: 1, endLine: 1 }] }],
    edges: [],
  };
  mocks.get.mockResolvedValueOnce(repo).mockResolvedValueOnce(repo).mockResolvedValueOnce(null);
  mocks.generate.mockImplementation(async (_files, _model, _signal, onExplanation) => {
    onExplanation?.(diagram.explanation[0]);
    return diagram;
  });
  const response = await POST(request(false), params);
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.artifact.diagram).toEqual(diagram);
  expect(mocks.put).toHaveBeenCalledWith("repos/123/artifacts", "diagram", result.artifact);

  mocks.get.mockReset();
  mocks.get.mockResolvedValueOnce(repo).mockResolvedValueOnce(result.artifact);
  const restored = await GET(new Request("http://localhost:3000/api/repositories/123/diagram"), params);
  expect(await restored.json()).toEqual({ artifact: result.artifact, stale: false });
});

it("streams source-checked explanation events before the complete diagram", async () => {
  const repo = {
    id: "123",
    fullName: "owner/public",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: "TypeScript",
    importedAt: "2026-12-19T00:00:00.000Z",
    partial: false,
    warnings: [],
    files: [{ path: "src/api.ts", size: 10, content: "export function api() {}" }],
  };
  const diagram = {
    title: "Service",
    explanation: [{ text: "Requests enter through the API.", citations: [{ path: "src/api.ts", startLine: 1, endLine: 1 }] }],
    nodes: [{ id: "api", label: "API", description: "Accepts requests.", citations: [{ path: "src/api.ts", startLine: 1, endLine: 1 }] }],
    edges: [],
  };
  mocks.get.mockResolvedValue(repo);
  mocks.generate.mockImplementation(async (_files, _model, _signal, onExplanation) => {
    onExplanation?.(diagram.explanation[0]);
    return diagram;
  });
  const response = await POST(new Request(
    "http://localhost:3000/api/repositories/123/diagram",
    {
      method: "POST",
      headers: { Accept: "text/event-stream", "Content-Type": "application/json" },
      body: JSON.stringify({ consent: false }),
    },
  ), params);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const text = await response.text();
  expect(text.indexOf("event: explanation")).toBeLessThan(text.indexOf("event: diagram"));
  expect(text).toContain("Requests enter through the API.");
});
