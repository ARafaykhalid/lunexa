// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GithubLink } from "./githubLink";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows the GitHub logo and both connection options without server details", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    configured: false, source: "none", scopes: [], persistenceAvailable: true,
    oauthConfigured: true, oauthCallbackUrl: "http://localhost:3000/api/github/auth/callback",
  })));
  render(<GithubLink />);
  const button = screen.getByRole("button", { name: "Link GitHub account" });
  expect(button.querySelector("img")?.getAttribute("src")).toBe("/stack/github.svg");
  fireEvent.click(button);
  const link = await screen.findByRole("link", { name: "Continue with GitHub" });
  expect(link.getAttribute("href")).toBe("/api/github/auth");
  expect(screen.getByLabelText("GitHub personal access token")).toBeTruthy();
  expect(screen.queryByText(/localhost|callback|configure the oauth/i)).toBeNull();
});
