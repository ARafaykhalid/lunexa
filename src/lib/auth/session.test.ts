import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  createIndexes: vi.fn(),
  insert: vi.fn(),
  find: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/lib/mongo/client", () => ({
  mongoDatabase: async () => ({
    collection: () => ({
      createIndexes: mocks.createIndexes,
      insertOne: mocks.insert,
      findOne: mocks.find,
      deleteOne: mocks.remove,
    }),
  }),
}));
import { createSession, deleteSession, getSession } from "./session";
it("stores only a hashed session token and resolves a valid, unexpired session", async () => {
  const user = { id: "42", login: "person" };
  const token = await createSession(user);
  const inserted = mocks.insert.mock.calls[0]?.[0];
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(inserted.hash).toHaveLength(64);
  expect(inserted.hash).not.toContain(token);
  expect(inserted.user).toEqual(user);
  mocks.find.mockResolvedValue(inserted);
  expect(await getSession(token)).toEqual(user);
  expect(mocks.find).toHaveBeenCalledWith({
    hash: inserted.hash,
    expiresAt: { $gt: expect.any(Date) },
  });
  await deleteSession(token);
  expect(mocks.remove).toHaveBeenCalledWith({ hash: inserted.hash });
  expect(await getSession("invalid")).toBeNull();
});
