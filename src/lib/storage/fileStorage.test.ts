import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFileStorage } from "./fileStorage";

let directory = "";
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = "";
});
describe("file storage", () => {
  it("writes, lists, reads and deletes records", async () => {
    directory = await mkdtemp(join(tmpdir(), "repolens-storage-"));
    const storage = createFileStorage(directory);
    await storage.put("repos", "repo-1", { name: "test" });
    expect(await storage.list("repos")).toEqual(["repo-1"]);
    expect(await storage.get("repos", "repo-1")).toEqual({ name: "test" });
    await storage.delete("repos", "repo-1");
    expect(await storage.get("repos", "repo-1")).toBeNull();
  });
  it("serializes writes to the same key", async () => {
    directory = await mkdtemp(join(tmpdir(), "repolens-storage-"));
    const storage = createFileStorage(directory);
    await Promise.all([
      storage.put("repos", "same", 1),
      storage.put("repos", "same", 2),
    ]);
    expect(await storage.get("repos", "same")).toBe(2);
  });
  it("rejects path traversal in every key", async () => {
    directory = await mkdtemp(join(tmpdir(), "repolens-storage-"));
    const storage = createFileStorage(directory);
    await expect(storage.put("../outside", "file", 1)).rejects.toThrow(
      "Invalid storage key",
    );
    await expect(storage.get("repos", "../outside")).rejects.toThrow(
      "Invalid storage key",
    );
  });
});
