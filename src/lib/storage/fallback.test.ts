import { expect, it, vi } from "vitest";
vi.mock("node:fs/promises", () => ({
  mkdir: vi
    .fn()
    .mockRejectedValue(
      Object.assign(new Error("read only"), { code: "EROFS" }),
    ),
  readFile: vi.fn(),
  readdir: vi.fn(),
  rename: vi.fn(),
  unlink: vi.fn(),
  writeFile: vi.fn(),
}));
import { createFileStorage } from "./fileStorage";
it("falls back to memory and reports unavailable persistence on a read-only filesystem", async () => {
  const storage = createFileStorage("/read-only");
  await storage.put("repos", "one", { value: 1 });
  expect(storage.persistenceAvailable).toBe(false);
  expect(await storage.get("repos", "one")).toEqual({ value: 1 });
  expect(await storage.list("repos")).toEqual(["one"]);
  await storage.delete("repos", "one");
  expect(await storage.get("repos", "one")).toBeNull();
});
