import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), ask: vi.fn() }));
vi.mock("@/lib/storage", () => ({
  storage: { get: mocks.get, put: mocks.put },
}));
vi.mock("../ask/route", () => ({ POST: mocks.ask }));
import { GET, POST } from "./route";
const params = { params: Promise.resolve({ id: "123" }) };
const now = "2026-12-19T00:00:00.000Z";
const repository = {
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
};
const answer = {
  claims: [],
  uncertainty: "No evidence.",
  discardedCitations: 0,
};
beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.ask.mockReset();
});
it("does not return an overview from an older snapshot", async () => {
  mocks.get
    .mockResolvedValueOnce(repository)
    .mockResolvedValueOnce({
      snapshotAt: "2020-01-01T00:00:00.000Z",
      generatedAt: now,
      answer,
    });
  const response = await GET(new Request("http://localhost:3000/api"), params);
  expect(await response.json()).toEqual({ overview: null, stale: true });
});
it("saves a validated generated overview against the current snapshot", async () => {
  mocks.get.mockResolvedValue(repository);
  mocks.ask.mockResolvedValue(Response.json({ answer }));
  const request = new Request(
    "http://localhost:3000/api/repositories/123/overview",
    { method: "POST", body: JSON.stringify({ consent: false }) },
  );
  const response = await POST(request, params);
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data.overview).toMatchObject({ snapshotAt: now, answer });
  expect(mocks.put).toHaveBeenCalledWith(
    "repos/123/artifacts",
    "overview",
    data.overview,
  );
});
it("does not save when the assistant rejects the request", async () => {
  mocks.get.mockResolvedValue(repository);
  mocks.ask.mockResolvedValue(
    Response.json(
      { error: { code: "CONSENT_REQUIRED", message: "Consent required." } },
      { status: 403 },
    ),
  );
  const request = new Request(
    "http://localhost:3000/api/repositories/123/overview",
    { method: "POST", body: JSON.stringify({ consent: false }) },
  );
  const response = await POST(request, params);
  expect(response.status).toBe(403);
  expect(mocks.put).not.toHaveBeenCalled();
});
