// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { HeaderActions } from "./headerActions";

afterEach(cleanup);

it("shows a labeled GitHub link only for the open repository", () => {
  const { rerender } = render(<HeaderActions />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Switch color theme" }),
  ).toBeTruthy();
  rerender(
    <HeaderActions repository="ARafaykhalid/islamiyat-research-winrt" />,
  );
  const link = screen.getByRole("link", { name: "Open repository on GitHub" });
  expect(link.textContent).toBe("GitHub");
  expect(link.getAttribute("href")).toBe(
    "https://github.com/ARafaykhalid/islamiyat-research-winrt",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  rerender(<HeaderActions />);
  expect(screen.queryByRole("link")).toBeNull();
});
