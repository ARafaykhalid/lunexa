// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MarkdownPreview } from "./markdownPreview";
afterEach(cleanup);
it("renders a small Markdown subset and treats HTML-like draft content as text", () => {
  const { container } = render(<MarkdownPreview markdown={'# Documentation\n\nA paragraph with `inline code` and &lt;img src=x onerror=alert(1)&gt; plus <svg onload=alert(1)>.\n\n- First item\n- Second item'} />);
  expect(screen.getByRole("heading", { name: "Documentation" })).toBeTruthy();
  expect(screen.getByText("inline code").tagName).toBe("CODE");
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
  expect(container.querySelector("img, script, svg")).toBeNull();
});
it("highlights fenced source without interpreting markup", () => {
 const {container}=render(<MarkdownPreview markdown={'Example\n```ts\nconst title = "<script>";\n```'}/>);
 expect(container.querySelector('pre [data-syntax="keyword"]')?.textContent).toBe("const");
 expect(container.querySelector('pre')?.textContent).toBe('const title = "<script>";');
 expect(container.querySelector('script')).toBeNull();
});
