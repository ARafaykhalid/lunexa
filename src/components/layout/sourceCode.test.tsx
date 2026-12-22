// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { SourceCode } from "./sourceCode";
afterEach(cleanup);
it("highlights a line range and renders source as text", () => {
  const { container } = render(
    <SourceCode
      content={"first\n<script>alert(1)</script>\nthird"}
      line={2}
      endLine={3}
    />,
  );
  expect(container.querySelector("mark")?.textContent).toBe(
    "<script>alert(1)</script>\nthird",
  );
  expect(container.querySelector("script")).toBeNull();
  expect(container.querySelector('pre[aria-hidden="true"]')?.textContent).toBe(
    "1\n2\n3",
  );
});

it("renders syntax tokens as text and preserves selected lines", () => {
  const tokens = [
    [
      { text: "const", kind: "keyword" as const },
      { text: " x", kind: "plain" as const },
    ],
  ];
  const { container } = render(
    <SourceCode content="const x" line={1} endLine={1} tokens={tokens} />,
  );
  expect(container.querySelector("mark")?.textContent).toBe("const x");
  expect(container.querySelector(".font-semibold")?.textContent).toBe("const");
});
