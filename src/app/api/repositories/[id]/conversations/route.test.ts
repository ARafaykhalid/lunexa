import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: mocks }));
import { GET, POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.list.mockReset();
});
it("creates a conversation bound to the current repository snapshot", async () => {
  const now = new Date().toISOString();
  mocks.get.mockResolvedValue({
    id: "123",
    fullName: "owner/repo",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: null,
    importedAt: now,
    partial: false,
    warnings: [],
    files: [],
  });
  const request = new Request(
    "http://localhost:3000/api/repositories/123/conversations",
    { method: "POST", body: JSON.stringify({ title: "First question" }) },
  );
  const response = await POST(request, params);
  expect(response.status).toBe(201);
  const { conversation } = await response.json();
  expect(conversation).toMatchObject({
    repoId: "123",
    title: "First question",
    snapshotAt: now,
    turns: [],
  });
  expect(mocks.put).toHaveBeenCalledWith(
    "repos/123/conversations",
    conversation.id,
    conversation,
  );
});
it("lists only validated conversation summaries", async () => {
  const now = new Date().toISOString();
  mocks.list.mockResolvedValue(["valid", "invalid"]);
  mocks.get
    .mockResolvedValueOnce({
      id: "12fcfd9b-5140-46d1-9be7-b4b1f0b33333",
      repoId: "123",
      title: "First",
      createdAt: now,
      updatedAt: now,
      snapshotAt: now,
      turns: [],
    })
    .mockResolvedValueOnce({ id: "invalid" });
  const response = await GET(new Request("http://localhost:3000/api"), params);
  expect((await response.json()).conversations).toEqual([
    {
      id: "12fcfd9b-5140-46d1-9be7-b4b1f0b33333",
      title: "First",
      updatedAt: now,
    },
  ]);
});
