// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FileTree } from "./fileTree";
afterEach(cleanup);
it("opens folders by click or keyboard and opens the selected file", () => {
  const open = vi.fn();
  render(
    <FileTree
      files={[
        { path: "src/main.ts", size: 10 },
        { path: "README.md", size: 20 },
      ]}
      selected=""
      onOpen={open}
    />,
  );
  const folder = screen.getByRole("treeitem", { name: "src" });
  fireEvent.click(folder);
  expect(folder.getAttribute("aria-expanded")).toBe("true");
  const file = within(folder).getByRole("treeitem", { name: "main.ts" });
  fireEvent.click(file);
  expect(open).toHaveBeenCalledWith("src/main.ts");
  expect(folder.getAttribute("aria-expanded")).toBe("true");
  fireEvent.keyDown(folder, { key: "ArrowLeft" });
  expect(folder.getAttribute("aria-expanded")).toBe("false");
  fireEvent.keyDown(folder, { key: "ArrowRight" });
  expect(folder.getAttribute("aria-expanded")).toBe("true");
});
it("loads large groups incrementally without removing files", () => {
  const files = Array.from({ length: 205 }, (_, index) => ({
    path: `file-${String(index).padStart(3, "0")}.ts`,
    size: 1,
  }));
  render(<FileTree files={files} selected="" onOpen={() => undefined} />);
  expect(screen.getAllByRole("treeitem")).toHaveLength(201);
  fireEvent.click(
    screen.getByRole("treeitem", { name: "Show more (5 remaining)" }),
  );
  expect(screen.getAllByRole("treeitem")).toHaveLength(205);
});
