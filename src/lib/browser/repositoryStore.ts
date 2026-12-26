import { repositorySchema, type Repository } from "@/schemas/repository";
import { artifactSchema, artifactIdentity, type BrowserArtifact } from "@/schemas/ai/artifact";
import { z } from "zod";

const databaseName = "lunexa-repositories";
const storeName = "repositories";
const artifactStore = "artifacts";
const versionStore = "repository-versions";
let opening: Promise<IDBDatabase> | undefined;
function openDatabase(): Promise<IDBDatabase> {
  if (!opening)
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 3);
      let blocked = false;
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName))
          request.result.createObjectStore(storeName, { keyPath: "key" });
        if (!request.result.objectStoreNames.contains(artifactStore))
          request.result.createObjectStore(artifactStore, { keyPath: ["owner", "repoId", "kind", "id"] });
        if (!request.result.objectStoreNames.contains(versionStore))
          request.result.createObjectStore(versionStore, { keyPath: "key" });
      };
      request.onsuccess = () => {
        const database = request.result;
        if (blocked) {
          database.close();
          return;
        }
        database.onversionchange = () => {
          database.close();
          opening = undefined;
        };
        resolve(database);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("Could not open browser storage."));
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Close other Lunexa tabs to update browser storage."));
      };
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  return opening;
}

export type { BrowserArtifact } from "@/schemas/ai/artifact";

/** Save generated data separately so replacing a snapshot preserves its history. */
export async function saveBrowserArtifact(owner: string, artifact: BrowserArtifact): Promise<void> {
  const parsed = artifactSchema.parse(artifact);
  if (new TextEncoder().encode(JSON.stringify(parsed)).byteLength > 1024 * 1024)
    throw new Error("This saved item is too large to restore to the workspace.");
  const { repoId, id } = artifactIdentity(parsed);
  keyFor(owner, repoId);
  const database = await openDatabase();
  const transaction = database.transaction(artifactStore, "readwrite");
  transaction.objectStore(artifactStore).put({ owner, repoId, id, ...parsed });
  await transactionDone(transaction);
}

export async function listBrowserArtifacts(owner: string, repoId: string): Promise<BrowserArtifact[]> {
  keyFor(owner, repoId);
  const database = await openDatabase();
  const transaction = database.transaction(artifactStore, "readonly");
  const values: unknown[] = await valueOf(transaction.objectStore(artifactStore).getAll(
    IDBKeyRange.bound([owner, repoId, "", ""], [owner, repoId, "\uffff", "\uffff"]),
  ));
  return values.map((value) => parseStoredArtifact(value, owner, repoId));
}
function parseStoredArtifact(value: unknown, owner: string, repoId: string): BrowserArtifact {
    const record = z.object({ owner: z.literal(owner), repoId: z.literal(repoId), id: z.string() }).parse(value);
    if (typeof value !== "object" || value === null || !("kind" in value) || !("value" in value))
      throw new Error("Invalid browser storage record.");
    const parsed = artifactSchema.parse(value.kind === "overview" || value.kind === "diagram" ? { kind: value.kind, repoId, value: value.value } : { kind: value.kind, value: value.value });
    const identity = artifactIdentity(parsed);
    if (identity.id !== record.id || identity.repoId !== repoId)
      throw new Error("Invalid browser storage record.");
    return parsed;
}

/** Read the snapshot and its artifacts in one transaction for a consistent restore. */
export async function getBrowserBundle(owner: string, repoId: string): Promise<{ repository: Repository; artifacts: BrowserArtifact[] } | null> {
  const key = keyFor(owner, repoId);
  const database = await openDatabase();
  const transaction = database.transaction([storeName, artifactStore], "readonly");
  const repositoryRequest = transaction.objectStore(storeName).get(key);
  const artifactsRequest = transaction.objectStore(artifactStore).getAll(IDBKeyRange.bound([owner, repoId, "", ""], [owner, repoId, "\uffff", "\uffff"]));
  const [raw, values]: [unknown, unknown[]] = await Promise.all([valueOf(repositoryRequest), valueOf(artifactsRequest)]);
  if (raw === undefined) return null;
  if (typeof raw !== "object" || raw === null || !("owner" in raw) || raw.owner !== owner || !("repository" in raw))
    throw new Error("Invalid browser storage record.");
  const repository = repositorySchema.parse(raw.repository);
  if (repository.id !== repoId) throw new Error("Invalid browser storage record.");
  return { repository, artifacts: values.map((value) => parseStoredArtifact(value, owner, repoId)) };
}

export async function deleteBrowserArtifact(owner: string, repoId: string, kind: BrowserArtifact["kind"], id: string): Promise<void> {
  keyFor(owner, repoId);
  z.enum(["conversation", "document", "overview", "diagram"]).parse(kind);
  if (kind === "overview" || kind === "diagram" ? id !== kind : !z.uuid().safeParse(id).success)
    throw new Error("Invalid artifact ID.");
  const database = await openDatabase();
  const transaction = database.transaction(artifactStore, "readwrite");
  transaction.objectStore(artifactStore).delete([owner, repoId, kind, id]);
  await transactionDone(transaction);
}
function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ?? new Error("Browser storage transaction failed."),
      );
    transaction.onerror = () =>
      reject(
        transaction.error ?? new Error("Browser storage transaction failed."),
      );
  });
}
function valueOf<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Browser storage request failed."));
  });
}
function keyFor(owner: string, id: string) {
  if (!/^(?:anonymous|\d{1,20})$/.test(owner) || !/^\d{1,20}$/.test(id))
    throw new Error("Invalid repository owner or ID.");
  return `${owner}:${id}`;
}
function versionKey(owner: string, fullName: string) {
  keyFor(owner, "0");
  if (!/^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i.test(fullName)) throw new Error("Invalid repository name.");
  return `${owner}:${fullName.toLowerCase()}`;
}
export type ImportBaseline = { key: string; version: string };
/** Capture an identity/version before staging so deletion or a newer import wins. */
export async function browserImportBaseline(owner: string, fullName: string): Promise<ImportBaseline> {
  const key = versionKey(owner, fullName);
  const database = await openDatabase();
  const transaction = database.transaction(versionStore, "readwrite");
  const done = transactionDone(transaction);
  void done.catch(() => undefined);
  const store = transaction.objectStore(versionStore);
  const value: unknown = await valueOf(store.get(key));
  const version = typeof value === "object" && value !== null && "version" in value && typeof value.version === "string" ? value.version : crypto.randomUUID();
  if (value === undefined) store.put({ key, version });
  else if (typeof value !== "object" || value === null || !("version" in value) || typeof value.version !== "string") { transaction.abort(); await done.catch(() => undefined); throw new Error("Invalid browser storage record."); }
  await done;
  return { key, version };
}
/** Atomically compare the pre-import version and commit only if no other action changed it. */
export async function saveBrowserRepositoryIfUnchanged(owner: string, value: Repository, baseline: ImportBaseline): Promise<void> {
  const repository = repositorySchema.parse(value);
  if (baseline.key !== versionKey(owner, repository.fullName)) throw new Error("The repository identity changed during import. Try again.");
  const key = keyFor(owner, repository.id);
  const database = await openDatabase();
  const transaction = database.transaction([storeName, versionStore], "readwrite");
  const done = transactionDone(transaction);
  void done.catch(() => undefined);
  const store = transaction.objectStore(storeName);
  const versions = transaction.objectStore(versionStore);
  const [current, existing]: [unknown, unknown] = await Promise.all([valueOf(versions.get(baseline.key)), valueOf(store.get(key))]);
  if (typeof current !== "object" || current === null || !("version" in current) || current.version !== baseline.version) {
    transaction.abort();
    await done.catch(() => undefined);
    throw new Error("The repository changed or was removed during import. Start the import again.");
  }
  if (existing !== undefined) {
    const parsed = z.object({ owner: z.literal(owner), repository: repositorySchema }).safeParse(existing);
    if (!parsed.success || parsed.data.repository.id !== repository.id || parsed.data.repository.fullName.toLowerCase() !== repository.fullName.toLowerCase()) {
      transaction.abort();
      await done.catch(() => undefined);
      throw new Error("This repository ID belongs to a different saved repository. Remove or migrate it before importing.");
    }
  }
  const repositoryVersion = crypto.randomUUID();
  const nextVersion = crypto.randomUUID();
  store.put({ key, owner, repository, version: repositoryVersion });
  versions.put({ key: baseline.key, version: nextVersion });
  await done;
}
export async function getBrowserRepository(
  owner: string,
  id: string,
): Promise<Repository | null> {
  const key = keyFor(owner, id);
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const value: unknown = await valueOf(
    transaction.objectStore(storeName).get(key),
  );
  if (value === undefined) return null;
  if (
    typeof value !== "object" ||
    value === null ||
    !("owner" in value) ||
    value.owner !== owner ||
    !("repository" in value)
  )
    throw new Error("Invalid browser storage record.");
  const repository = repositorySchema.parse(value.repository);
  if (repository.id !== id) throw new Error("Invalid browser storage record.");
  return repository;
}
export async function listBrowserRepositories(
  owner: string,
): Promise<Repository[]> {
  keyFor(owner, "0");
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const values: unknown[] = await valueOf(
    transaction.objectStore(storeName).getAll(IDBKeyRange.bound(`${owner}:`, `${owner}:\uffff`)),
  );
  return values.flatMap((value) => {
    if (typeof value !== "object" || value === null || !("owner" in value) ||
        value.owner !== owner || !("repository" in value) || !("key" in value))
      throw new Error("Invalid browser storage record.");
    const repository = repositorySchema.parse(value.repository);
    if (value.key !== keyFor(owner, repository.id))
      throw new Error("Invalid browser storage record.");
    return [repository];
  });
}
export async function deleteBrowserRepository(
  owner: string,
  id: string,
): Promise<void> {
  const key = keyFor(owner, id);
  const database = await openDatabase();
  const transaction = database.transaction([storeName, artifactStore, versionStore], "readwrite");
  const done = transactionDone(transaction);
  void done.catch(() => undefined);
  const raw: unknown = await valueOf(transaction.objectStore(storeName).get(key));
  if (raw !== undefined) {
    if (typeof raw !== "object" || raw === null || !("owner" in raw) || raw.owner !== owner || !("repository" in raw)) { transaction.abort(); await done.catch(() => undefined); throw new Error("Invalid browser storage record."); }
    const repository = repositorySchema.parse(raw.repository);
    if (repository.id !== id) { transaction.abort(); await done.catch(() => undefined); throw new Error("Invalid browser storage record."); }
    transaction.objectStore(versionStore).put({ key: versionKey(owner, repository.fullName), version: crypto.randomUUID() });
  }
  transaction.objectStore(storeName).delete(key);
  transaction.objectStore(artifactStore).delete(IDBKeyRange.bound([owner, id, "", ""], [owner, id, "\uffff", "\uffff"]));
  await done;
}
