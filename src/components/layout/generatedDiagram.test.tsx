// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { GeneratedDiagram } from "./generatedDiagram";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("generates an interactive diagram and opens a referenced source line", async () => {
  const diagram = {
    title: "Service",
    explanation: [
      {
        text: "The API delegates request handling to the service layer.",
        citations: [{ path: "src/api.ts", startLine: 2, endLine: 3 }],
      },
    ],
    nodes: [
      {
        id: "api",
        label: "API",
        description: "Handles requests.",
        citations: [{ path: "src/api.ts", startLine: 2, endLine: 3 }],
      },
      {
        id: "storage",
        label: "Storage",
        description: "Stores service data.",
        citations: [{ path: "src/storage.ts", startLine: 5, endLine: 6 }],
      },
    ],
    edges: [
      {
        from: "api",
        to: "storage",
        label: "reads",
        citations: [{ path: "src/api.ts", startLine: 2, endLine: 3 }],
      },
    ],
  };
  const artifact = {
    snapshotAt: "2026-12-19T00:00:00.000Z",
    generatedAt: "2026-12-19T00:00:00.000Z",
    diagram,
  };
  const stream = [
    `event: status\ndata: ${JSON.stringify({ message: "Reading source and building the architecture." })}\n\n`,
    `event: explanation\ndata: ${JSON.stringify({ explanation: diagram.explanation[0] })}\n\n`,
    `event: diagram\ndata: ${JSON.stringify({ artifact })}\n\n`,
  ].join("");
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementation(
        async (url: string, init?: RequestInit) => {
          if (url === "/api/ai/status") return Response.json({ configured: true });
          if (init?.method === "POST")
            return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
          return Response.json({ artifact: null, stale: false });
        },
      ),
  );
  const onOpen = vi.fn();
  render(<GeneratedDiagram repoId="123" isPrivate={false} onOpen={onOpen} />);
  const generate = screen.getByRole("button", { name: "Generate architecture map" });
  await waitFor(() => expect(generate.hasAttribute("disabled")).toBe(false));
  fireEvent.click(generate);
  expect(
    await screen.findByRole("group", { name: /Service architecture map/ }),
  ).toBeTruthy();
  expect(await screen.findByText("The API delegates request handling to the service layer.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Copy Mermaid" })).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: "src/api.ts:2-3" })[0]!);
  expect(onOpen).toHaveBeenCalledWith("src/api.ts", 2, 3);
});
