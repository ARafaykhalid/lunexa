// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ArchitectureBoundary } from "./architectureBoundary";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("isolates a rendering failure and retries the architecture pane", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  let broken = true;
  function Graph() {
    if (broken) throw new Error("internal detail");
    return <p>Architecture recovered</p>;
  }
  render(<><p>Repository navigation remains available</p><ArchitectureBoundary><Graph /></ArchitectureBoundary></>);
  expect(screen.getByRole("alert").textContent).toContain("could not be displayed");
  expect(screen.queryByText("internal detail")).toBeNull();
  expect(screen.getByText("Repository navigation remains available")).toBeTruthy();
  broken = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByText("Architecture recovered")).toBeTruthy();
});
