// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
vi.mock("@/components/ui", () => ({
  Button: ({ loading, variant, ...props }: ComponentProps<"button"> & { loading?: boolean; variant?: string }) => { void loading; void variant; return <button {...props} />; },
  Input: (props: ComponentProps<"input">) => <input {...props} />,
  Select: ({ options, onValueChange, ...props }: ComponentProps<"select"> & { options: { value: string; label: string }[]; onValueChange: (value: string) => void }) => <select {...props} onChange={(event) => onValueChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>,
  Checkbox: () => null,
}));
vi.mock("./markdownPreview", () => ({ MarkdownPreview: ({ markdown }: { markdown: string }) => <pre>{markdown}</pre> }));
import { Documentation } from "./documentation";
const base = { id: "de1d5c4a-bd20-4cae-9f96-502d65428c41", repoId: "123", snapshotAt: "2026-12-19T00:00:00.000Z", createdAt: "2026-12-19T00:00:00.000Z", scope: "symbol", path: "src/a.ts", symbol: "target", answer: { claims: [{ text: "Returns one", citations: [{ path: "src/a.ts", startLine: 2, endLine: 2 }] }], uncertainty: "", discardedCitations: 0 } };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function setup(response: Response) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/ai/status") return Response.json({ configured: true });
    if (init?.method === "POST") return response;
    return Response.json({ documents: [] });
  });
  vi.stubGlobal("fetch", fetcher);
  render(<Documentation repoId="123" isPrivate={false} onOpen={() => undefined} />);
  fireEvent.change(screen.getByLabelText("Documentation scope"), { target: { value: "symbol" } });
  return fetcher;
}
it("requires a symbol name before sending a generation request", async () => {
  const fetcher = setup(Response.json({ document: base, stale: false }));
  fireEvent.change(screen.getByLabelText("Symbol source file path"), { target: { value: "src/a.ts" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Generate draft" }));
  expect((await screen.findByRole("status")).textContent).toContain("function or class name");
  expect(fetcher.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
});
it("requires an exact source file path before sending a generation request", async () => {
  const fetcher = setup(Response.json({ document: base, stale: false }));
  fireEvent.change(screen.getByLabelText("Function or class name"), { target: { value: "target" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Generate draft" }));
  expect((await screen.findByRole("status")).textContent).toContain("exact symbol source file path");
  expect(fetcher.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
});
it.each(["More than one function or class has that name in this file.", "No matching function or class was found in that file."])("shows the server resolution error: %s", async (message) => {
  setup(Response.json({ error: { message } }, { status: 409 }));
  fireEvent.change(screen.getByLabelText("Symbol source file path"), { target: { value: "src/a.ts" } });
  fireEvent.change(screen.getByLabelText("Function or class name"), { target: { value: "target" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Generate draft" }));
  expect(await screen.findByText(message)).toBeTruthy();
});
it("sends exact symbol selection and displays the resulting symbol in the draft", async () => {
  const fetcher = setup(Response.json({ document: base, stale: false }));
  fireEvent.change(screen.getByLabelText("Symbol source file path"), { target: { value: "src/a.ts" } });
  fireEvent.change(screen.getByLabelText("Function or class name"), { target: { value: "target" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Generate draft" }).hasAttribute("disabled")).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Generate draft" }));
  await waitFor(() => expect(fetcher.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true));
  const post = fetcher.mock.calls.find(([, init]) => init?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ scope: "symbol", path: "src/a.ts", symbol: "target" });
  expect(await screen.findByText(/Symbol: `target` in `src\/a.ts`/)).toBeTruthy();
});
