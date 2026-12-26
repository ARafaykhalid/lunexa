import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ owner: "42", importRepository: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => name === "lunexa-workspace" ? { value: "i".repeat(43) } : { value: "session" } }) }));
vi.mock("@/lib/auth/session", () => ({ sessionCookie: "lunexa-session", getSession: async () => ({ id: mocks.owner, login: "user" }) }));
vi.mock("@/lib/github/importRepository", () => ({ importRepository: mocks.importRepository }));
import { POST } from "./route";
import { GET as readJob } from "./[jobId]/route";
import { GET as readSnapshot } from "./[jobId]/snapshot/route";
import { commitBrowserImport, type BrowserImportJob } from "@/lib/browser/import";
import { browserImportBaseline, deleteBrowserRepository, getBrowserRepository, saveBrowserArtifact, deleteBrowserArtifact } from "@/lib/browser/repositoryStore";
import { restoreBrowserWorkspace } from "@/lib/browser/workspace";
import { GET as getWorkspace, POST as restoreSnapshot } from "../route";
import { POST as restoreArtifact } from "../artifacts/route";
import { POST as reconcile } from "../reconcile/route";
import { GET as verifyLease, POST as acquireLease, DELETE as releaseLease } from "../lease/route";
import { scopedWorkspace, workspaceStore } from "@/lib/storage/workspaceStorage";

const snapshot = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [{ path: "index.ts", size: 1, content: "x" }] };
const request = (url: string, owner: string, options: RequestInit = {}) => new Request(`http://localhost${url}`, { ...options, headers: { "X-Lunexa-Owner": owner, ...(options.headers ?? {}) } });
beforeEach(() => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.owner = "42";
  mocks.importRepository.mockReset().mockResolvedValue(snapshot);
});
const conversation = { id: "de1d5c4a-bd20-4cae-9f96-502d65428c41", repoId: "123", title: "History", createdAt: snapshot.importedAt, updatedAt: snapshot.importedAt, snapshotAt: snapshot.importedAt, turns: [] };
afterEach(async () => { await deleteBrowserArtifact("42", "123", "conversation", conversation.id); await deleteBrowserRepository("42", "123"); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("imports to an account-scoped temporary job and commits its result in IndexedDB", async () => {
  const baseline = await browserImportBaseline("42", "owner/repo");
  const started = await POST(request("/api/workspace/import", "42", { method: "POST", body: JSON.stringify({ repository: "owner/repo" }) }));
  expect(started.status).toBe(202);
  const { job } = await started.json() as { job: BrowserImportJob };
  const params = { params: Promise.resolve({ jobId: job.id }) };
  await vi.waitFor(async () => {
    const response = await readJob(request("/api/workspace/import/job", "42"), params);
    expect((await response.json()).job.status).toBe("completed");
  });
  mocks.owner = "43";
  expect((await readSnapshot(request("/api/workspace/import/job/snapshot", "43"), params)).status).toBe(404);
  expect((await readSnapshot(request("/api/workspace/import/job/snapshot", "42"), params)).status).toBe(409);
  mocks.owner = "42";
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit = {}) => {
    if (url === "/api/workspace/lease") return init.method === "POST" ? acquireLease(request(url, "42", init)) : init.method === "DELETE" ? releaseLease(request(url, "42", init)) : verifyLease(request(url, "42", init));
    return readSnapshot(request(url, "42", init), params);
  }));
  await commitBrowserImport("42", { ...job, status: "completed", repositoryId: "123" }, baseline);
  expect(await getBrowserRepository("42", "123")).toEqual(snapshot);
  expect(await getBrowserRepository("43", "123")).toBeNull();
  await saveBrowserArtifact("42", { kind: "conversation", value: conversation });
  const temporary = workspaceStore(scopedWorkspace("i".repeat(43), "42"));
  await temporary.delete("repos", "123");
  await temporary.put("repos/123/documents", "obsolete", { deleted: true });
  await temporary.put("repos", "456", { deleted: true });
  await temporary.put("repos/456/documents", "obsolete", { deleted: true });
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit = {}) => {
    if (url === "/api/workspace" && !init.method) return getWorkspace();
    if (url === "/api/workspace") return restoreSnapshot(request(url, "42", init));
    if (url === "/api/workspace/artifacts") return restoreArtifact(request(url, "42", init));
    if (url === "/api/workspace/reconcile") return reconcile(request(url, "42", init));
    if (url === "/api/workspace/lease") return init.method === "POST" ? acquireLease(request(url, "42", init)) : releaseLease(request(url, "42", init));
    throw new Error(`Unexpected URL: ${url}`);
  }));
  await restoreBrowserWorkspace();
  expect(await temporary.get("repos", "123")).toEqual(snapshot);
  expect(await temporary.get("repos/123/conversations", conversation.id)).toEqual(conversation);
  expect(await temporary.get("repos/123/documents", "obsolete")).toBeNull();
  expect(await temporary.get("repos", "456")).toBeNull();
  expect(await temporary.get("repos/456/documents", "obsolete")).toBeNull();
});

it("rejects concurrent workspace writes and a second restore while a restore lease is active", async () => {
  const start = await acquireLease(request("/api/workspace/lease", "42", { method: "POST" }));
  expect(start.status).toBe(200);
  const { token } = await start.json() as { token: string };
  expect((await acquireLease(request("/api/workspace/lease", "42", { method: "POST" }))).status).toBe(409);
  const body = JSON.stringify({ repository: snapshot, artifacts: [] });
  expect((await restoreSnapshot(request("/api/workspace", "42", { method: "POST", body }))).status).toBe(409);
  expect((await restoreArtifact(request("/api/workspace/artifacts", "42", { method: "POST", body: JSON.stringify({ kind: "conversation", value: conversation }) }))).status).toBe(409);
  expect((await restoreSnapshot(request("/api/workspace", "42", { method: "POST", headers: { "X-Lunexa-Restore": token }, body }))).status).toBe(204);
  expect((await releaseLease(request("/api/workspace/lease", "42", { method: "DELETE", headers: { "X-Lunexa-Restore": token } }))).status).toBe(204);
  expect((await restoreArtifact(request("/api/workspace/artifacts", "42", { method: "POST", body: JSON.stringify({ kind: "conversation", value: conversation }) }))).status).toBe(204);
});
