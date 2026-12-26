// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ open: vi.fn(), restore: vi.fn() }));
vi.mock("@/lib/browser/workspace", () => ({ browserWorkspace: mocks.open, restoreBrowserWorkspace: mocks.restore }));
vi.mock("./repositoryLookup", () => ({ RepositoryLookup: () => <div>Browser repositories</div> }));
import { BrowserWorkspace } from "./browserWorkspace";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); mocks.open.mockReset(); mocks.restore.mockReset(); });
it("shows the product introduction and browser storage note with repository import", async () => {
  mocks.open.mockResolvedValue({ owner: "anonymous" });
  mocks.restore.mockResolvedValue({ owner: "anonymous", repositories: [] });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ user: null, configured: false })));
  render(<BrowserWorkspace />);
  expect(await screen.findByRole("heading", { name: "Map a GitHub repository" })).toBeTruthy();
  fireEvent.click(await screen.findByRole("button",{name:"Settings"}));
  expect(screen.getByText("Repository snapshots are stored in this browser.")).toBeTruthy();
  expect(await screen.findByText("Browser repositories")).toBeTruthy();
});
it("does not show repository UI when restoration fails", async () => {
  mocks.open.mockResolvedValue({ owner: "42" });
  mocks.restore.mockRejectedValue(new Error("The account changed."));
  render(<BrowserWorkspace />);
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
  expect(screen.queryByText("Browser repositories")).toBeNull();
});
it("does not mount an old account's repositories after an account switch", async () => {
  mocks.open.mockResolvedValue({ owner: "42" });
  mocks.restore.mockResolvedValue({ owner: "42", repositories: [] });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ user: { id: "43", login: "bob" }, configured: true })));
  render(<BrowserWorkspace />);
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
  expect(screen.queryByText("Browser repositories")).toBeNull();
});
it("hides account data during sign-out and refuses to reveal it on failure", async () => {
  mocks.open.mockResolvedValue({ owner: "42" });
  mocks.restore.mockResolvedValue({ owner: "42", repositories: [] });
  let finish: ((response: Response) => void) | undefined;
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
    if (url === "/api/auth/session" && init?.method === "DELETE") return new Promise<Response>((resolve) => { finish = resolve; });
    if (url === "/api/auth/session") return Promise.resolve(Response.json({ user: { id: "42", login: "alice" }, configured: true }));
    if (url === "/api/recent") return Promise.resolve(Response.json({ repositories: [] }));
    return Promise.resolve(Response.json({ connected: false }));
  }));
  render(<BrowserWorkspace />);
  const button = await screen.findByRole("button", { name: "Sign out" });
  expect(await screen.findByText("Browser repositories")).toBeTruthy();
  fireEvent.click(button);
  expect(screen.queryByText("Browser repositories")).toBeNull();
  finish?.(new Response(null, { status: 503 }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Could not confirm sign-out"));
  expect(screen.queryByText("Browser repositories")).toBeNull();
});
it.each(["Settings", "Link private GitHub repositories"])("connects private access from %s and clears the token", async (trigger) => {
  mocks.open.mockResolvedValue({ owner: "42" });
  mocks.restore.mockResolvedValue({ owner: "42", repositories: [] });
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/auth/session") return Response.json({ user: { id: "42", login: "alice" }, configured: true });
    if (url === "/api/recent") return Response.json({ repositories: [] });
    if (url === "/api/auth/github-credential" && init?.method === "PUT") return Response.json({ connected: true, expiresAt: new Date(Date.now() + 60_000).toISOString() });
    return Response.json({ connected: false, expiresAt: null });
  });
  vi.stubGlobal("fetch", fetcher);
  render(<BrowserWorkspace />);
  fireEvent.click(await screen.findByRole("button",{name:trigger}));
  const input = await screen.findByLabelText("GitHub personal access token") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "test-token-only" } });
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledWith("/api/auth/github-credential", expect.objectContaining({ method: "PUT", headers: expect.objectContaining({ "X-Lunexa-Owner": "42" }), body: JSON.stringify({ token: "test-token-only", consent: true }) })));
  expect(input.value).toBe("");
});

it("links visitors to GitHub sign-in from the header", async () => {
  mocks.open.mockResolvedValue({ owner: "anonymous" });
  mocks.restore.mockResolvedValue({ owner: "anonymous", repositories: [] });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ user: null, configured: true })));
  render(<BrowserWorkspace />);
  const link = await screen.findByRole("link", { name: "Link GitHub account" });
  expect(link.textContent).toBe("Link");
  expect(link.getAttribute("href")).toBe("/api/auth/signin");
});

it("renders the home page while browser storage opens", () => {
  mocks.open.mockReturnValue(new Promise(() => {}));
  render(<BrowserWorkspace />);
  expect(screen.getByRole("heading", { name: "Map a GitHub repository" })).toBeTruthy();
  expect(screen.getByRole("status", { name: "Loading repositories" })).toBeTruthy();
  expect(screen.queryByText("Browser repositories")).toBeNull();
});
