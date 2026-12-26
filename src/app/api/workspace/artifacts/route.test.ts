import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), scope: vi.fn() }));
vi.mock("@/lib/storage/workspaceStorage", () => ({ workspaceId: mocks.scope, workspaceStore: () => ({ get: mocks.get, put: mocks.put }) }));
import { GET, POST } from "./route";
const time = "2026-12-19T00:00:00.000Z";
const repo = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: time, partial: false, warnings: [], files: [] };
const conversation = { id: "de1d5c4a-bd20-4cae-9f96-502d65428c41", repoId: "123", title: "History", createdAt: time, updatedAt: time, snapshotAt: time, turns: [] };
const request = (body: unknown, owner = "42") => new Request("http://localhost/api/workspace/artifacts", { method: "POST", headers: { "X-Lunexa-Owner": owner }, body: JSON.stringify(body) });
beforeEach(() => { vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1"); mocks.scope.mockReset().mockResolvedValue(`42:${"a".repeat(43)}`); mocks.get.mockReset().mockResolvedValue(repo); mocks.put.mockReset(); });
afterEach(() => vi.unstubAllEnvs());
it("restores valid history into the matching temporary repository", async () => {
  expect((await POST(request({ kind: "conversation", value: conversation }))).status).toBe(204);
  expect(mocks.put).toHaveBeenCalledWith("repos/123/conversations", conversation.id, conversation);
});
it("refuses account switches and artifacts without their repository", async () => {
  expect((await POST(request({ kind: "conversation", value: conversation }, "43"))).status).toBe(409);
  mocks.get.mockResolvedValue(null);
  expect((await POST(request({ kind: "conversation", value: conversation }))).status).toBe(404);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("rejects malformed and oversized items", async () => {
  expect((await POST(request({ kind: "conversation", value: { ...conversation, id: "../bad" } }))).status).toBe(400);
  expect((await POST(request({ kind: "conversation", value: { ...conversation, title: "x".repeat(1024 * 1024) } }))).status).toBe(400);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("exports only the requested account's matching saved item", async () => {
  mocks.get.mockResolvedValue(conversation);
  const query = `?kind=conversation&repoId=123&id=${conversation.id}`;
  const response = await GET(new Request(`http://localhost/api/workspace/artifacts${query}`, { headers: { "X-Lunexa-Owner": "42" } }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ artifact: { kind: "conversation", value: conversation } });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await GET(new Request(`http://localhost/api/workspace/artifacts${query}`, { headers: { "X-Lunexa-Owner": "43" } }))).status).toBe(409);
  mocks.get.mockResolvedValue({ ...conversation, repoId: "456" });
  expect((await GET(new Request(`http://localhost/api/workspace/artifacts${query}`, { headers: { "X-Lunexa-Owner": "42" } }))).status).toBe(404);
});
it("round-trips a generated overview under its repository", async () => {
  const overview = { snapshotAt: time, generatedAt: time, answer: { claims: [], uncertainty: "", discardedCitations: 0 } };
  expect((await POST(request({ kind: "overview", repoId: "123", value: overview }))).status).toBe(204);
  expect(mocks.put).toHaveBeenCalledWith("repos/123/artifacts", "overview", overview);
  mocks.get.mockResolvedValue(overview);
  const response = await GET(new Request("http://localhost/api/workspace/artifacts?kind=overview&repoId=123&id=overview", { headers: { "X-Lunexa-Owner": "42" } }));
  expect(await response.json()).toEqual({ artifact: { kind: "overview", repoId: "123", value: overview } });
});
