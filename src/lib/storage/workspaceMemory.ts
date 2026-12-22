import type { Storage } from "./fileStorage";
import type { Repository } from "@/schemas/repository";
import { artifactIdentity, type BrowserArtifact } from "@/schemas/ai/artifact";

export interface WorkspaceMemory extends Storage {
  replaceRepository(repository: Repository, artifacts: BrowserArtifact[]): Promise<void>;
  retainRepositories(ids: string[]): Promise<void>;
}

/** Process-local working copy only. The browser is responsible for durable snapshots. */
export function createWorkspaceMemory(maxBytes = 64 * 1024 * 1024): WorkspaceMemory {
  const data = new Map<string, string>();
  let used = 0;
  const size = (entry: string, value: string) => Buffer.byteLength(entry, "utf8") + Buffer.byteLength(value, "utf8");
  const remove = (entry: string) => {
    const value = data.get(entry);
    if (value !== undefined) { used -= size(entry, value); data.delete(entry); }
  };
  const key = (collection: string, id?: string) => {
    const segments = collection.split("/");
    if (
      !segments.length ||
      segments.some((part) => !/^[a-zA-Z0-9_-]{1,200}$/.test(part)) ||
      (id !== undefined && !/^[a-zA-Z0-9_-]{1,200}$/.test(id))
    )
      throw new Error("Invalid storage key");
    return id === undefined ? `${collection}/` : `${collection}/${id}`;
  };
  return {
    persistenceAvailable: false,
    async retainRepositories(ids) {
      if (ids.some((id) => !/^\d{1,20}$/.test(id))) throw new Error("Invalid repository ID");
      const allowed = new Set(ids);
      for (const entry of data.keys()) {
        const match = /^repos\/(\d{1,20})(?:\/|$)/.exec(entry);
        if (match?.[1] && !allowed.has(match[1])) remove(entry);
      }
    },
    async replaceRepository(repository, artifacts) {
      const repoKey = key("repos", repository.id);
      const pending = new Map<string, string>();
      pending.set(repoKey, JSON.stringify(repository));
      for (const artifact of artifacts) {
        const { repoId, id, collection } = artifactIdentity(artifact);
        if (repoId !== repository.id) throw new Error("Artifact repository mismatch");
        const artifactKey = key(`repos/${repoId}/${collection}`, id);
        if (pending.has(artifactKey)) throw new Error("Duplicate artifact");
        pending.set(artifactKey, JSON.stringify(artifact.value));
      }
      const prefix = `repos/${repository.id}/`;
      let nextUsed = used;
      for (const [entry, value] of data)
        if (entry === repoKey || entry.startsWith(prefix)) nextUsed -= size(entry, value);
      for (const [entry, value] of pending) nextUsed += size(entry, value);
      if (nextUsed > maxBytes) throw new Error("WORKSPACE_CAPACITY");
      for (const entry of data.keys()) if (entry === repoKey || entry.startsWith(prefix)) remove(entry);
      for (const [entry, value] of pending) { data.set(entry, value); used += size(entry, value); }
    },
    async get<T>(collection: string, id: string) {
      const value = data.get(key(collection, id));
      return value === undefined ? null : (JSON.parse(value) as T);
    },
    async put<T>(collection: string, id: string, value: T) {
      const json = JSON.stringify(value);
      if (json === undefined) throw new Error("Value is not JSON serializable");
      const entry = key(collection, id);
      const previous = data.get(entry);
      const nextUsed = used - (previous === undefined ? 0 : size(entry, previous)) + size(entry, json);
      if (nextUsed > maxBytes) throw new Error("WORKSPACE_CAPACITY");
      data.set(entry, json);
      used = nextUsed;
    },
    async delete(collection: string, id: string) {
      remove(key(collection, id));
    },
    async list(collection: string) {
      const prefix = key(collection);
      return [...data.keys()]
        .filter(
          (entry) =>
            entry.startsWith(prefix) &&
            !entry.slice(prefix.length).includes("/"),
        )
        .map((entry) => entry.slice(prefix.length))
        .sort();
    },
  };
}
