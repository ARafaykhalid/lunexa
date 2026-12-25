// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ save: vi.fn(), restore: vi.fn() }));
vi.mock("@/lib/browser/repositoryStore", () => ({ saveBrowserArtifact: mocks.save }));
vi.mock("@/lib/browser/workspace", () => ({ restoreBrowserRepository: mocks.restore }));
import { GeneratedOverview } from "./generatedOverview";

const overview = { snapshotAt: "2026-12-19T00:00:00.000Z", generatedAt: "2026-12-19T01:00:00.000Z", answer: { claims: [], uncertainty: "Draft", discardedCitations: 0 } };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); mocks.save.mockReset(); mocks.restore.mockReset(); });
function setup(post: Response) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/ai/status") return Response.json({ configured: true });
    if (url === "/api/workspace/lease") return init?.method === "POST" ? Response.json({ token: "a".repeat(43) }) : new Response(null, { status: 204 });
    if (init?.method === "POST") return post;
    return Response.json({ overview: null, stale: false });
  });
  vi.stubGlobal("fetch", fetcher);
  render(<GeneratedOverview repoId="123" browserOwner="42" isPrivate={false} onOpen={() => undefined} />);
  return fetcher;
}
it("persists the generated overview and supplies the expected account", async () => {
  const fetcher = setup(Response.json({ overview, stale: false }));
  const button = screen.getByRole("button", { name: "Generate overview" });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(mocks.save).toHaveBeenCalledWith("42", { kind: "overview", repoId: "123", value: overview }));
  const post = fetcher.mock.calls.find(([url, init]) => url.endsWith("/overview") && init?.method === "POST");
  expect(post?.[1]?.headers).toEqual(expect.objectContaining({ "X-Lunexa-Owner": "42" }));
});
it("keeps the draft visible and reports a browser storage failure", async () => {
  mocks.save.mockRejectedValue(new Error("quota"));
  setup(Response.json({ overview, stale: false }));
  const button = screen.getByRole("button", { name: "Generate overview" });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  fireEvent.click(button);
  await screen.findByRole("alert");
  expect(screen.getByRole("alert").textContent).toContain("could not be saved in browser storage");
  expect(screen.getByText("Draft")).toBeTruthy();
});
it("does not save a response rejected after an account switch", async () => {
  setup(Response.json({ error: { message: "The account changed." } }, { status: 409 }));
  const button = screen.getByRole("button", { name: "Generate overview" });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  fireEvent.click(button);
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
  expect(mocks.save).not.toHaveBeenCalled();
});
