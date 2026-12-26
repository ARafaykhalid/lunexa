import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import {
  deleteBrowserRepository,
  getBrowserRepository,
  listBrowserRepositories,
  saveBrowserArtifact,
  listBrowserArtifacts,
  deleteBrowserArtifact,
  browserImportBaseline,
  saveBrowserRepositoryIfUnchanged,
} from "./repositoryStore";
import type { Repository } from "@/schemas/repository";
async function saveBrowserRepository(owner: string, repository: Repository) {
  await saveBrowserRepositoryIfUnchanged(owner, repository, await browserImportBaseline(owner, repository.fullName));
}

it("stores an entire snapshot in browser storage and can remove it", async () => {
  const repository = {
    id: "123",
    fullName: "owner/repo",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: null,
    importedAt: new Date().toISOString(),
    partial: false,
    warnings: [],
    files: [{ path: "index.ts", size: 1, content: "x" }],
  };
  await saveBrowserRepository("42", repository);
  expect(await getBrowserRepository("42", "123")).toEqual(repository);
  expect(await getBrowserRepository("43", "123")).toBeNull();
  expect(
    (await listBrowserRepositories("42")).map((value) => value.id),
  ).toContain("123");
  expect(await listBrowserRepositories("43")).toEqual([]);
  await deleteBrowserRepository("42", "123");
  expect(await getBrowserRepository("42", "123")).toBeNull();
});
it("does not resurrect a deleted repository or overwrite a newer import", async () => {
  const repo = { id: "555", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
  await saveBrowserRepository("42", repo);
  const beforeDeletion = await browserImportBaseline("42", "owner/repo");
  await deleteBrowserRepository("42", "555");
  await expect(saveBrowserRepositoryIfUnchanged("42", repo, beforeDeletion)).rejects.toThrow("changed or was removed");
  expect(await getBrowserRepository("42", "555")).toBeNull();
  const first = await browserImportBaseline("42", "owner/repo");
  const second = await browserImportBaseline("42", "owner/repo");
  await saveBrowserRepositoryIfUnchanged("42", { ...repo, branch: "new" }, second);
  await expect(saveBrowserRepositoryIfUnchanged("42", { ...repo, branch: "old" }, first)).rejects.toThrow("changed or was removed");
  expect((await getBrowserRepository("42", "555"))?.branch).toBe("new");
  await deleteBrowserRepository("42", "555");
});
it("retains a name tombstone across a new import followed by deletion, and rejects aliases", async () => {
  const repo = { id: "556", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
  const older = await browserImportBaseline("43", "owner/repo");
  const newer = await browserImportBaseline("43", "owner/repo");
  await saveBrowserRepositoryIfUnchanged("43", repo, newer);
  await deleteBrowserRepository("43", repo.id);
  await expect(saveBrowserRepositoryIfUnchanged("43", repo, older)).rejects.toThrow("changed or was removed");
  const alias = await browserImportBaseline("43", "owner/old-name");
  await expect(saveBrowserRepositoryIfUnchanged("43", repo, alias)).rejects.toThrow("identity changed");
});
it("rejects a transferred ID until its old-name snapshot is explicitly removed", async () => {
  const old = { id: "557", fullName: "owner/old", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
  await saveBrowserRepository("44", old);
  const staleOld = await browserImportBaseline("44", "owner/old");
  const newName = { ...old, fullName: "owner/new" };
  const newBaseline = await browserImportBaseline("44", "owner/new");
  await expect(saveBrowserRepositoryIfUnchanged("44", newName, newBaseline)).rejects.toThrow("different saved repository");
  expect((await getBrowserRepository("44", old.id))?.fullName).toBe("owner/old");
  await deleteBrowserRepository("44", old.id);
  await saveBrowserRepositoryIfUnchanged("44", newName, newBaseline);
  await expect(saveBrowserRepositoryIfUnchanged("44", old, staleOld)).rejects.toThrow("changed or was removed");
  expect((await getBrowserRepository("44", old.id))?.fullName).toBe("owner/new");
  await deleteBrowserRepository("44", old.id);
});

it("keeps account-scoped conversations, documents, overviews, and architecture maps across repository re-imports", async () => {
  const time = "2026-12-19T00:00:00.000Z";
  const repo = { id: "321", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: time, partial: false, warnings: [], files: [] };
  const conversation = { id: "de1d5c4a-bd20-4cae-9f96-502d65428c41", repoId: "321", title: "History", createdAt: time, updatedAt: time, snapshotAt: time, turns: [] };
  const document = { id: "6f7674ca-ea92-4130-92b6-41f1c2a21118", repoId: "321", snapshotAt: time, createdAt: time, scope: "repository" as const, answer: { claims: [], uncertainty: "", discardedCitations: 0 } };
  const overview = { snapshotAt: time, generatedAt: time, answer: { claims: [], uncertainty: "", discardedCitations: 0 } };
  const diagram = {
    snapshotAt: time,
    generatedAt: time,
    diagram: {
      title: "Service",
      explanation: [{ text: "Requests enter the service.", citations: [{ path: "src/api.ts", startLine: 1, endLine: 2 }] }],
      nodes: [{ id: "api", label: "API", description: "Handles requests.", citations: [{ path: "src/api.ts", startLine: 1, endLine: 2 }] }],
      edges: [],
    },
  };
  await saveBrowserRepository("42", repo);
  await saveBrowserArtifact("42", { kind: "conversation", value: conversation });
  await saveBrowserArtifact("42", { kind: "document", value: document });
  await saveBrowserArtifact("42", { kind: "overview", repoId: "321", value: overview });
  await saveBrowserArtifact("42", { kind: "diagram", repoId: "321", value: diagram });
  await saveBrowserRepository("42", { ...repo, importedAt: "2026-12-19T01:00:00.000Z" });
  expect(await listBrowserArtifacts("42", "321")).toEqual([
    { kind: "conversation", value: conversation },
    { kind: "diagram", repoId: "321", value: diagram },
    { kind: "document", value: document },
    { kind: "overview", repoId: "321", value: overview },
  ]);
  expect(await listBrowserArtifacts("43", "321")).toEqual([]);
  await deleteBrowserArtifact("42", "321", "conversation", conversation.id);
  expect(await listBrowserArtifacts("42", "321")).toEqual([{ kind: "diagram", repoId: "321", value: diagram }, { kind: "document", value: document }, { kind: "overview", repoId: "321", value: overview }]);
  await saveBrowserArtifact("43", { kind: "document", value: document });
  await deleteBrowserRepository("42", "321");
  expect(await listBrowserArtifacts("42", "321")).toEqual([]);
  expect(await listBrowserArtifacts("43", "321")).toEqual([{ kind: "document", value: document }]);
  await deleteBrowserArtifact("43", "321", "document", document.id);
});

it("rejects saved artifacts too large to restore before writing them", async () => {
  const time = "2026-12-19T00:00:00.000Z";
  const value = { id: "6f7674ca-ea92-4130-92b6-41f1c2a21118", repoId: "321", snapshotAt: time, createdAt: time, scope: "repository" as const, answer: { claims: [{ text: "Claim", citations: [{ path: "x".repeat(1024 * 1024), startLine: 1, endLine: 1 }] }], uncertainty: "", discardedCitations: 0 } };
  await expect(saveBrowserArtifact("42", { kind: "document", value })).rejects.toThrow("too large to restore");
  expect(await listBrowserArtifacts("42", "321")).toEqual([]);
});

it("rejects records whose stored key and repository identity disagree", async () => {
  const repository = {
    id: "999", fullName: "owner/repo", description: null,
    defaultBranch: "main", isPrivate: false, language: null,
    importedAt: new Date().toISOString(), partial: false, warnings: [], files: [],
  };
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("lunexa-repositories", 3);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction("repositories", "readwrite");
    transaction.objectStore("repositories").put({ key: "42:123", owner: "42", repository });
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
  await expect(getBrowserRepository("42", "123")).rejects.toThrow("Invalid browser storage record");
  await expect(listBrowserRepositories("42")).rejects.toThrow("Invalid browser storage record");
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction("repositories", "readwrite");
    transaction.objectStore("repositories").delete("42:123");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
  database.close();
});
