import "fake-indexeddb/auto";
import { expect, it } from "vitest";

it("upgrades existing browser snapshots without losing them", async () => {
  const snapshot = { id: "123", fullName: "owner/repo", description: null, defaultBranch: "main", isPrivate: false, language: null, importedAt: "2026-12-19T00:00:00.000Z", partial: false, warnings: [], files: [] };
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("lunexa-repositories", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("repositories", { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction("repositories", "readwrite");
    transaction.objectStore("repositories").put({ key: "42:123", owner: "42", repository: snapshot });
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
  database.close();
  const { getBrowserRepository, listBrowserArtifacts } = await import("./repositoryStore");
  expect(await getBrowserRepository("42", "123")).toEqual(snapshot);
  expect(await listBrowserArtifacts("42", "123")).toEqual([]);
});
