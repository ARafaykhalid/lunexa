// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountBoundary } from "./accountBoundary";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("hides sensitive content on focus before revalidating and blocks on an account switch", async () => {
  let resolveNext: ((response: Response) => void) | undefined;
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ user: { id: "42" } })).mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveNext = resolve; }));
  vi.stubGlobal("fetch", fetcher);
  render(<AccountBoundary owner="42"><p>Private source</p></AccountBoundary>);
  expect(await screen.findByText("Private source")).toBeTruthy();
  fireEvent.focus(window);
  await waitFor(() => expect(screen.getByText("Private source").closest("[inert]")).toBeTruthy());
  resolveNext?.(Response.json({ user: { id: "43" } }));
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
  expect(screen.queryByText("Private source")).toBeNull();
});
it("fails closed when account verification is unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<AccountBoundary owner="42"><p>Private source</p></AccountBoundary>);
  await screen.findByRole("alert");
  expect(screen.queryByText("Private source")).toBeNull();
});
it("hides an old account's content on a cross-tab session change", async () => {
  let finish: ((response: Response) => void) | undefined;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ user: { id: "42" } })).mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; })));
  render(<AccountBoundary owner="42"><p>Private source</p></AccountBoundary>);
  expect(await screen.findByText("Private source")).toBeTruthy();
  fireEvent(window, new StorageEvent("storage", { key: "lunexa-account-changed", newValue: "changed" }));
  await waitFor(() => expect(screen.getByText("Private source").closest("[inert]")).toBeTruthy());
  finish?.(Response.json({ user: { id: "43" } }));
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
});

it("preserves the mounted workspace when the same user returns", async () => {
  const fetcher = vi.fn(async () => Response.json({ user: { id: "42" } }));
  vi.stubGlobal("fetch", fetcher);
  render(<AccountBoundary owner="42"><input aria-label="Draft" /></AccountBoundary>);
  const draft = await screen.findByLabelText("Draft") as HTMLInputElement;
  fireEvent.change(draft, { target: { value: "expressjs/express" } });
  const visibility = vi.spyOn(document, "visibilityState", "get");
  try {
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(draft.closest("[inert]")).toBeTruthy();
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    fireEvent.focus(window);
    await waitFor(() => expect(draft.closest("[inert]")).toBeNull());
    expect(screen.getByLabelText("Draft")).toBe(draft);
    expect(draft.value).toBe("expressjs/express");
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {
    visibility.mockRestore();
  }
});
