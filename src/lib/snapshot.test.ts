import { expect, it } from "vitest";
import { isSnapshotStale } from "./snapshot";
it("keeps artifacts valid for the same indexed commit but invalidates changed snapshots", () => {
  expect(
    isSnapshotStale(
      { snapshotAt: "old", snapshotKey: "sha:policy:public" },
      { importedAt: "new", snapshotKey: "sha:policy:public" },
    ),
  ).toBe(false);
  expect(
    isSnapshotStale(
      { snapshotAt: "old", snapshotKey: "sha:policy:private" },
      { importedAt: "new", snapshotKey: "sha:policy:public" },
    ),
  ).toBe(true);
  expect(
    isSnapshotStale(
      { snapshotAt: "old" },
      { importedAt: "new", snapshotKey: "sha:policy:public" },
    ),
  ).toBe(true);
});
