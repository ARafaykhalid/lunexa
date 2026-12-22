/** A snapshot key includes commit, visibility and index policy; legacy records use import time. */
export function isSnapshotStale(
  saved: { snapshotKey?: string; snapshotAt: string },
  current: { snapshotKey?: string; importedAt: string },
): boolean {
  if (saved.snapshotKey && current.snapshotKey)
    return saved.snapshotKey !== current.snapshotKey;
  return saved.snapshotAt !== current.importedAt;
}
