// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PreviewExplorer } from "./previewExplorer";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("opens the selected public source using the existing tree", () => {
  render(<PreviewExplorer name="sindresorhus/escape-string-regexp" partial={false} aiConfigured={true} files={[{ path: "a.ts", size: 1, content: "first source" }, { path: "b.ts", size: 1, content: "second source" }]} />);
  expect(screen.getByText("first source")).toBeTruthy();
  const first = screen.getByRole("treeitem", { name: "a.ts" });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowDown" });
  const second = screen.getByRole("treeitem", { name: "b.ts" });
  expect(document.activeElement).toBe(second);
  fireEvent.keyDown(second, { key: "Enter" });
  expect(screen.getByText("second source")).toBeTruthy();
  expect(screen.queryByText("first source")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("b.ts");
});
it("opens an inferred relationship and asks only after explicit submission", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ answer: { claims: [{ text: "Supported", citations: [{ path: "b.ts", startLine: 1, endLine: 1 }] }], uncertainty: "", discardedCitations: 0 } }));
  vi.stubGlobal("fetch", fetcher);
  render(<PreviewExplorer name="sindresorhus/escape-string-regexp" partial={false} aiConfigured={true} edges={[{ from: "b.ts", to: "a.ts", line: 1 }]} files={[{ path: "a.ts", size: 1, content: "first source" }, { path: "b.ts", size: 1, content: "second source" }]} />);
  expect(fetcher).not.toHaveBeenCalled();
  const relationship = screen.getByRole("button", { name: "b.ts:1 → a.ts" });
  relationship.focus();
  expect(document.activeElement).toBe(relationship);
  fireEvent.click(relationship);
  expect(screen.getByText("second source")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("b.ts · line 1");
  fireEvent.change(screen.getByLabelText("Ask about this public preview"), { target: { value: "What is this?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  expect(await screen.findByText("Supported")).toBeTruthy();
  expect(screen.getByText("Supported").closest('[aria-live="polite"]')).toBeTruthy();
  expect(fetcher).toHaveBeenCalledWith("/api/preview/ask", expect.objectContaining({ method: "POST", body: JSON.stringify({ question: "What is this?" }) }));
});
it("explains missing Gemini configuration and cannot submit a question", () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<PreviewExplorer name="sindresorhus/escape-string-regexp" partial={false} aiConfigured={false} files={[{ path: "a.ts", size: 1, content: "source" }]} />);
  expect(screen.getByText("The assistant is unavailable because Gemini is not configured on this server.")).toBeTruthy();
  expect(screen.getByLabelText("Ask about this public preview").getAttribute("aria-describedby")).toBe("preview-question-help");
  expect(screen.getByRole("button", { name: "Ask" }).hasAttribute("disabled")).toBe(true);
  fireEvent.submit(screen.getByRole("button", { name: "Ask" }).closest("form")!);
  expect(fetcher).not.toHaveBeenCalled();
});
it("announces an answer error and associates it with the question", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { message: "Please try again." } }, { status: 503 })));
  render(<PreviewExplorer name="sindresorhus/escape-string-regexp" partial={false} aiConfigured={true} files={[{ path: "a.ts", size: 1, content: "source" }]} />);
  const input = screen.getByLabelText("Ask about this public preview");
  fireEvent.change(input, { target: { value: "What is this?" } });
  fireEvent.submit(input.closest("form")!);
  expect((await screen.findByRole("alert")).textContent).toBe("Please try again.");
  expect(input.getAttribute("aria-describedby")).toContain("preview-question-error");
});
