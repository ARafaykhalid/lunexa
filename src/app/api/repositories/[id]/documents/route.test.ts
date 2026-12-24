import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  list: vi.fn(),
  ask: vi.fn(),
}));
vi.mock("@/lib/storage", () => ({
  storage: { get: mocks.get, put: mocks.put, list: mocks.list },
}));
vi.mock("../ask/route", () => ({ POST: mocks.ask }));
import { GET, POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const now = "2026-12-19T00:00:00.000Z";
const repo = {
  id: "123",
  fullName: "owner/repo",
  description: null,
  defaultBranch: "main",
  isPrivate: false,
  language: null,
  importedAt: now,
  partial: false,
  warnings: [],
  files: [{ path: "src/main.ts", size: 8, content: "const x=1" }],
};
const request = (body: object) =>
  new Request("http://localhost:3000/api/repositories/123/documents", {
    method: "POST",
    body: JSON.stringify(body),
  });
beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.list.mockReset();
  mocks.ask.mockReset();
});
it("rejects a file scope with no readable matching source before calling AI", async () => {
  mocks.get.mockResolvedValue(repo);
  const response = await POST(
    request({ scope: "file", path: "missing", consent: false }),
    params,
  );
  expect(response.status).toBe(404);
  expect(mocks.ask).not.toHaveBeenCalled();
});
it("stores generated documents with their source snapshot and scope", async () => {
  mocks.get.mockResolvedValue(repo);
  mocks.ask.mockResolvedValue(
    Response.json({
      answer: {
        claims: [],
        uncertainty: "No evidence.",
        discardedCitations: 0,
      },
    }),
  );
  const response = await POST(
    request({ scope: "file", path: "src", consent: false }),
    params,
  );
  expect(response.status).toBe(201);
  const { document } = await response.json();
  expect(document).toMatchObject({
    repoId: "123",
    snapshotAt: now,
    scope: "file",
    path: "src",
  });
  expect(mocks.put).toHaveBeenCalledWith(
    "repos/123/documents",
    document.id,
    document,
  );
});
it("marks documents from older snapshots as stale", async () => {
  mocks.get
    .mockResolvedValueOnce(repo)
    .mockResolvedValueOnce({
      id: "12fcfd9b-5140-46d1-9be7-b4b1f0b33333",
      repoId: "123",
      snapshotAt: "2020-01-01T00:00:00.000Z",
      createdAt: now,
      scope: "repository",
      answer: { claims: [], uncertainty: "", discardedCitations: 0 },
    });
  mocks.list.mockResolvedValue(["12fcfd9b-5140-46d1-9be7-b4b1f0b33333"]);
  const response = await GET(new Request("http://localhost:3000/api"), params);
  expect((await response.json()).documents[0].stale).toBe(true);
});
it("requires an exact readable API route and rejects directories or unrelated files", async () => {
  mocks.get.mockResolvedValue({ ...repo, files: [...repo.files, { path: "src/app/api/users/route.ts", size: 20, content: "export function GET() {}" }, { path: "src/app/api/hidden/route.ts", size: 1, excluded: "sensitive file" }] });
  for (const path of ["src/app/api/users", "src/app/api/users/route.ts/", "src/main.ts", "src/app/api/hidden/route.ts", "../src/app/api/users/route.ts"]) {
    const response = await POST(request({ scope: "endpoint", path, consent: false }), params);
    expect(response.status).toBe(404);
  }
  expect(mocks.ask).not.toHaveBeenCalled();
});
it("requests and saves endpoint documentation only with a route citation", async () => {
  const path = "src/app/api/users/route.ts";
  mocks.get.mockResolvedValue({ ...repo, files: [{ path, size: 20, content: "export function GET() {}" }] });
  mocks.ask.mockResolvedValueOnce(Response.json({ answer: { claims: [], uncertainty: "No evidence", discardedCitations: 0 } }));
  expect((await POST(request({ scope: "endpoint", path, consent: false }), params)).status).toBe(422);
  expect(mocks.put).not.toHaveBeenCalled();
  mocks.ask.mockResolvedValueOnce(Response.json({ answer: { claims: [{ text: "Handles GET", citations: [{ path, startLine: 1, endLine: 1 }] }], uncertainty: "", discardedCitations: 0 } }));
  const response = await POST(request({ scope: "endpoint", path, consent: false }), params);
  expect(response.status).toBe(201);
  expect((await response.json()).document).toMatchObject({ scope: "endpoint", path });
  const inner = mocks.ask.mock.calls[1]?.[0] as Request;
  expect(await inner.json()).toMatchObject({ reference: { path } });
});
it("accepts a root App Router API route as an endpoint", async () => {
  const path = "app/api/route.ts";
  mocks.get.mockResolvedValue({ ...repo, files: [{ path, size: 24, content: "export function GET() {}" }] });
  mocks.ask.mockResolvedValue(Response.json({ answer: { claims: [{ text: "Handles requests", citations: [{ path, startLine: 1, endLine: 1 }] }], uncertainty: "", discardedCitations: 0 } }));
  const response = await POST(request({ scope: "endpoint", path, consent: false }), params);
  expect(response.status).toBe(201);
  expect((await response.json()).document.path).toBe(path);
});
it("requires an exact source file and symbol name", async () => {
  for (const body of [{ scope: "symbol", consent: false }, { scope: "symbol", path: "src/main.ts", consent: false }, { scope: "symbol", symbol: "run", consent: false }]) {
    expect((await POST(request(body), params)).status).toBe(400);
  }
  expect(mocks.ask).not.toHaveBeenCalled();
});
it("rejects missing, excluded, and ambiguous function or class declarations", async () => {
  mocks.get.mockResolvedValue({ ...repo, files: [{ path: "src/a.ts", size: 70, content: "function same() {}\nclass same {}" }, { path: "src/hidden.ts", size: 2, content: "function hidden() {}", excluded: "sensitive" }] });
  expect((await POST(request({ scope: "symbol", path: "src", symbol: "same", consent: false }), params)).status).toBe(404);
  expect((await POST(request({ scope: "symbol", path: "src/a.ts", symbol: "missing", consent: false }), params)).status).toBe(404);
  expect((await POST(request({ scope: "symbol", path: "src/hidden.ts", symbol: "hidden", consent: false }), params)).status).toBe(404);
  expect((await POST(request({ scope: "symbol", path: "src/a.ts", symbol: "same", consent: false }), params)).status).toBe(409);
  expect(mocks.ask).not.toHaveBeenCalled();
});
it("requires citations overlapping the symbol range and stores its identity", async () => {
  const path = "src/a.ts";
  mocks.get.mockResolvedValue({ ...repo, files: [{ path, size: 60, content: "function target() {\n return 1;\n}\nfunction other() {}" }] });
  mocks.ask.mockResolvedValueOnce(Response.json({ answer: { claims: [{ text: "Other", citations: [{ path, startLine: 4, endLine: 4 }] }], uncertainty: "", discardedCitations: 0 } }));
  expect((await POST(request({ scope: "symbol", path, symbol: "target", consent: false }), params)).status).toBe(422);
  expect(mocks.put).not.toHaveBeenCalled();
  mocks.ask.mockResolvedValueOnce(Response.json({ answer: { claims: [{ text: "Returns one", citations: [{ path, startLine: 2, endLine: 2 }] }], uncertainty: "", discardedCitations: 0 } }));
  const response = await POST(request({ scope: "symbol", path, symbol: "target", consent: false }), params);
  expect(response.status).toBe(201);
  expect((await response.json()).document).toMatchObject({ scope: "symbol", path, symbol: "target" });
  const inner = mocks.ask.mock.calls[1]?.[0] as Request;
  expect(await inner.json()).toMatchObject({ reference: { path, line: 1, endLine: 3 } });
});
