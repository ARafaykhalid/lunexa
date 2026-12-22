import { expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
import { runInWorkspace, scopedWorkspace, transientStorage } from "./workspaceStorage";
it("isolates parallel asynchronous storage operations by browser workspace", async () => {
  const alice = scopedWorkspace("a".repeat(43), "1"),
    bob = scopedWorkspace("a".repeat(43), "2");
  await Promise.all([
    runInWorkspace(alice, async () => {
      await Promise.resolve();
      await transientStorage.put("repos", "42", { owner: "alice" });
    }),
    runInWorkspace(bob, async () => {
      await Promise.resolve();
      await transientStorage.put("repos", "42", { owner: "bob" });
    }),
  ]);
  expect(
    await runInWorkspace(alice, () => transientStorage.get("repos", "42")),
  ).toEqual({ owner: "alice" });
  expect(
    await runInWorkspace(bob, () => transientStorage.get("repos", "42")),
  ).toEqual({ owner: "bob" });
  await expect(transientStorage.get("repos", "42")).rejects.toThrow(
    "WORKSPACE_NOT_INITIALIZED",
  );
});
