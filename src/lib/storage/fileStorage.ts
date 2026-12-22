import "server-only";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const segment = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-zA-Z0-9_-]+$/);
function pathSegments(collection: string, id?: string): string[] {
  const parts = collection.split("/");
  if (
    !parts.length ||
    parts.some((part) => !segment.safeParse(part).success) ||
    (id !== undefined && !segment.safeParse(id).success)
  )
    throw new Error("Invalid storage key");
  return id === undefined ? parts : [...parts, `${id}.json`];
}

export interface Storage {
  get<T>(collection: string, id: string): Promise<T | null>;
  put<T>(collection: string, id: string, value: T): Promise<void>;
  delete(collection: string, id: string): Promise<void>;
  list(collection: string): Promise<string[]>;
  readonly persistenceAvailable: boolean;
}

/** Atomic JSON files with per-key write ordering. Falls back only for an unwritable data directory. */
export function createFileStorage(directory: string): Storage {
  const memory = new Map<string, string>();
  const pending = new Map<string, Promise<unknown>>();
  let persistenceAvailable = true;
  let initialized: Promise<void> | undefined;
  const ready = () =>
    (initialized ??= (async () => {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const probe = join(directory, `.write-test-${randomUUID()}`);
      await writeFile(probe, "", { flag: "wx", mode: 0o600 });
      await unlink(probe);
    })().catch((error: NodeJS.ErrnoException) => {
      if (
        error.code !== "EACCES" &&
        error.code !== "EPERM" &&
        error.code !== "EROFS"
      )
        throw error;
      persistenceAvailable = false;
    }));
  const key = (collection: string, id: string) =>
    pathSegments(collection, id).join("/");
  async function serial<T>(file: string, action: () => Promise<T>): Promise<T> {
    const previous = pending.get(file) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(action);
    pending.set(file, next);
    try {
      return await next;
    } finally {
      if (pending.get(file) === next) pending.delete(file);
    }
  }
  return {
    get persistenceAvailable() {
      return persistenceAvailable;
    },
    async get<T>(collection: string, id: string) {
      const file = key(collection, id);
      await ready();
      await pending.get(file)?.catch(() => undefined);
      if (!persistenceAvailable) {
        const value = memory.get(file);
        return value === undefined ? null : (JSON.parse(value) as T);
      }
      try {
        return JSON.parse(await readFile(join(directory, file), "utf8")) as T;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async put<T>(collection: string, id: string, value: T) {
      const file = key(collection, id);
      const json = JSON.stringify(value);
      if (json === undefined) throw new Error("Value is not JSON serializable");
      await ready();
      await serial(file, async () => {
        if (!persistenceAvailable) {
          memory.set(file, json);
          return;
        }
        const parent = join(directory, ...pathSegments(collection));
        await mkdir(parent, { recursive: true, mode: 0o700 });
        const target = join(directory, file);
        const temporary = `${target}.${randomUUID()}.tmp`;
        try {
          await writeFile(temporary, json, { flag: "wx", mode: 0o600 });
          await rename(temporary, target);
        } finally {
          await unlink(temporary).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error;
          });
        }
      });
    },
    async delete(collection: string, id: string) {
      const file = key(collection, id);
      await ready();
      await serial(file, async () => {
        if (!persistenceAvailable) {
          memory.delete(file);
          return;
        }
        try {
          await unlink(join(directory, file));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
      });
    },
    async list(collection: string) {
      const parts = pathSegments(collection);
      await ready();
      if (!persistenceAvailable) {
        const prefix = `${parts.join("/")}/`;
        return [...memory.keys()]
          .filter(
            (name) =>
              name.startsWith(prefix) &&
              !name.slice(prefix.length).includes("/") &&
              name.endsWith(".json"),
          )
          .map((name) => name.slice(prefix.length, -5))
          .sort();
      }
      try {
        return (
          await readdir(join(directory, ...parts), { withFileTypes: true })
        )
          .filter(
            (entry) =>
              entry.isFile() &&
              entry.name.endsWith(".json") &&
              segment.safeParse(entry.name.slice(0, -5)).success,
          )
          .map((entry) => entry.name.slice(0, -5))
          .sort();
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
    },
  };
}
