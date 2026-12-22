// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SourceSearch } from "./sourceSearch";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("reports account changes instead of a generic search error", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Reload the workspace." } }, { status: 409 }));
  vi.stubGlobal("fetch", fetcher);
  render(<SourceSearch repoId="123" browserOwner="42" onOpen={() => undefined} />);
  fireEvent.change(screen.getByLabelText("Search source"), { target: { value: "hello" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect((await screen.findByRole("alert")).textContent).toContain("account changed");
  expect(fetcher.mock.calls[0]?.[1]?.headers).toEqual({ "X-Lunexa-Owner": "42" });
});
