// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import RepositoryError from "./error";

afterEach(cleanup);

it("announces the failure and offers retry and a safe route home", () => {
  const retry = vi.fn();
  render(<RepositoryError error={new Error("sensitive internal details")} retry={retry} />);
  expect(screen.getByRole("alert").textContent).toContain("could not be displayed");
  expect(screen.queryByText("sensitive internal details")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByRole("link", { name: "Return to workspace" }).getAttribute("href")).toBe("/");
});
