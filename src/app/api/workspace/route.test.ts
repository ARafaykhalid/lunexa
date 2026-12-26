import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ put: vi.fn(), cookie: vi.fn(), session: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookie }),
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: mocks.session,
  sessionCookie: "lunexa-session",
}));
vi.mock("@/lib/storage/workspaceStorage", () => ({
  workspaceCookie: "lunexa-workspace",
  scopedWorkspace: (id: string, owner: string) => `${owner}:${id}`,
  workspaceStore: () => ({ replaceRepository: mocks.put }),
}));
import { POST } from "./route";
const snapshot = {
  id: "123",
  fullName: "owner/repo",
  description: null,
  defaultBranch: "main",
  isPrivate: false,
  language: null,
  importedAt: "2026-12-19T00:00:00.000Z",
  partial: false,
  warnings: [],
  files: [{ path: "src/index.ts", size: 1, content: "x" }],
};
const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Lunexa-Owner": "anonymous", ...headers },
    body: JSON.stringify({ repository: body, artifacts: [] }),
  });
beforeEach(() => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1"); vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1"); vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.put.mockReset();
  mocks.session.mockReset().mockResolvedValue(null);
  mocks.cookie.mockReturnValue({ value: "a".repeat(43) });
});
it("rejects a restore started under a different account", async () => {
  mocks.session.mockResolvedValue({ id: "42", login: "alice" });
  expect((await POST(request(snapshot))).status).toBe(409);
  expect(mocks.put).not.toHaveBeenCalled();
});
afterEach(() => vi.unstubAllEnvs());
it("keeps the unfinished browser-storage path disabled by default", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  expect((await POST(request(snapshot))).status).toBe(503);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("fails closed when the operator has not asserted a single-instance deployment", async () => {
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "");
  expect((await POST(request(snapshot))).status).toBe(503);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("restores a validated browser snapshot to a transient workspace", async () => {
  expect((await POST(request(snapshot))).status).toBe(204);
  expect(mocks.put).toHaveBeenCalledWith(
    expect.objectContaining({ fullName: "owner/repo" }),
    [],
  );
});
it("rejects invalid or oversized snapshots before writing", async () => {
  expect((await POST(request({ ...snapshot, id: "../bad" }))).status).toBe(400);
  expect(
    (
      await POST(
        request(snapshot, { "content-length": String(21 * 1024 * 1024) }),
      )
    ).status,
  ).toBe(400);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("reports temporary workspace capacity without claiming restore succeeded", async () => {
  mocks.put.mockRejectedValueOnce(new Error("WORKSPACE_CAPACITY"));
  const response = await POST(request(snapshot));
  expect(response.status).toBe(507);
  expect((await response.json()).error.code).toBe("WORKSPACE_CAPACITY");
});
it("rejects requests without an initialized workspace", async () => {
  mocks.cookie.mockReturnValue(undefined);
  expect((await POST(request(snapshot))).status).toBe(401);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("rejects artifacts belonging to a different repository", async () => {
  const date = "2026-12-19T00:00:00.000Z";
  const artifact = { kind: "conversation", value: { id: "de1d5c4a-bd20-4cae-9f96-502d65428c41", repoId: "456", title: "History", createdAt: date, updatedAt: date, snapshotAt: date, turns: [] } };
  const req = new Request("http://localhost:3000/api/workspace", {
    method: "POST", headers: { "X-Lunexa-Owner": "anonymous" },
    body: JSON.stringify({ repository: snapshot, artifacts: [artifact] }),
  });
  expect((await POST(req)).status).toBe(400);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("rejects sensitive file contents and strips values from environment examples", async () => {
  const sensitive = {
    ...snapshot,
    files: [{ path: ".env", size: 12, content: "TOKEN=secret" }],
  };
  expect((await POST(request(sensitive))).status).toBe(400);
  const example = {
    ...snapshot,
    files: [{ path: ".env.example", size: 12, content: "TOKEN=secret" }],
  };
  expect((await POST(request(example))).status).toBe(204);
  expect(mocks.put).toHaveBeenCalledWith(
    expect.objectContaining({
      files: [expect.objectContaining({ content: "TOKEN=" })],
    }),
    [],
  );
});
