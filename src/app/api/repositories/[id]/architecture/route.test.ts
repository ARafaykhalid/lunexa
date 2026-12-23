import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.get } }));
import { GET } from "./route";
afterEach(() => { vi.unstubAllEnvs(); mocks.get.mockReset(); });
it("returns source-grounded route relationships without treating them as import cycles", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [{ path: "src/client.ts", size: 20, content: 'fetch("/api/items");' }, { path: "src/app/api/items/route.ts", size: 1, content: "" }] });
  const response = await GET(new Request("http://localhost/api/repositories/123/architecture"), { params: Promise.resolve({ id: "123" }) });
  expect(response.status).toBe(200);
  const { graph } = await response.json();
  expect(graph.apiCalls).toEqual([{ from: "src/client.ts", to: "src/app/api/items/route.ts", line: 1, path: "/api/items" }]);
  expect(graph.cycles).toEqual([]);
});
it("returns declared external package evidence", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [{ path: "package.json", size: 30, content: '{"dependencies":{"react":"^19"}}' }, { path: "src/client.ts", size: 20, content: 'import "react";' }] });
  const response = await GET(new Request("http://localhost/api/repositories/123/architecture"), { params: Promise.resolve({ id: "123" }) });
  const { graph } = await response.json();
  expect(graph.externalPackages).toEqual([{ from: "src/client.ts", line: 1, package: "react", specifier: "react", manifest: "package.json", manifestLine: 1 }]);
});
it("returns JSX component usage with both source and import line provenance", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [{ path: "src/a.tsx", size: 30, content: 'import Card from "./card";\nconst Page = () => <Card />;' }, { path: "src/card.tsx", size: 1, content: "" }] });
  const response = await GET(new Request("http://localhost/api/repositories/123/architecture"), { params: Promise.resolve({ id: "123" }) });
  const { graph } = await response.json();
  expect(graph.components).toEqual([{ from: "src/a.tsx", to: "src/card.tsx", line: 2, importLine: 1, component: "Card" }]);
});
it("returns Prisma model relationships grounded in source and schema lines", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  mocks.get.mockResolvedValue({ id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [{ path: "src/db.ts", size: 90, content: 'import { PrismaClient } from "@prisma/client";\nconst db = new PrismaClient();\ndb.user.findMany();' }, { path: "prisma/schema.prisma", size: 25, content: "model User { id Int @id }" }] });
  const response = await GET(new Request("http://localhost/api/repositories/123/architecture"), { params: Promise.resolve({ id: "123" }) });
  const { graph } = await response.json();
  expect(graph.database).toEqual([{ from: "src/db.ts", line: 3, client: "db", constructorLine: 2, model: "User", schema: "prisma/schema.prisma", modelLine: 1, operation: "findMany" }]);
});
