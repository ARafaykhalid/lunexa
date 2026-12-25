import { afterEach, expect, it, vi } from "vitest";
import { extractPublishedDiagram, loadPublishedDiagram } from "./published";
import type { Repository } from "@/schemas/repository";

const repo: Repository = {
  id: "123",
  fullName: "Owner/App",
  isPrivate: false,
  description: null,
  defaultBranch: "main",
  language: "C++",
  importedAt: "2026-12-25T12:00:00Z",
  partial: false,
  warnings: [],
  files: [{ path: "App.xaml.cpp", content: "int main() {}", size: 13 }],
};
const mermaid = 'flowchart TD\n  a["App démarrage"]';
const box = { x: 0, y: 0, w: 100, h: 80 };
const props = {
  username: "owner",
  repo: "app",
  initialState: {
    visibility: "public",
    diagram: "$1",
    explanation: null,
    lastSuccessfulAt: "2026-12-25T08:00:00Z",
  },
  firstDrawing: {
    layout: {
      viewBox: box,
      groups: [],
      nodes: [
        {
          ...box,
          id: "a",
          title: "App démarrage",
          detail: null,
          file: "App.xaml.cpp",
          href: "https://github.com/Owner/App/blob/main/App.xaml.cpp",
          tone: "toneBlue",
          shape: "rect",
        },
      ],
      labels: [],
      edges: [],
    },
    text: { size: 1, widths: { title: [], file: [], label: [], group: [] } },
    candidates: [{ scale: 1, stretch: 1 }],
    desk: 0,
    phone: 0,
  },
};
function html(value = props) {
  // Flight uses UTF-8 byte counts, and the row following a text payload has no separator.
  const payload = `1:T${Buffer.byteLength(mermaid).toString(16)},${mermaid}2:${JSON.stringify([value])}\n`;
  return `<script>self.__next_f.push(${JSON.stringify([1, payload])})</script>`;
}
afterEach(() => vi.unstubAllGlobals());

it("preserves the exact Mermaid source and layout for the named public repository", () => {
  const artifact = extractPublishedDiagram(html(), "owner/app");
  expect(artifact?.gitDiagram.mermaid).toBe(mermaid);
  expect(artifact?.gitDiagram.layout).toEqual(props.firstDrawing.layout);
  expect(extractPublishedDiagram(html(), "owner/another")).toBeNull();
  expect(
    extractPublishedDiagram(
      html({
        ...props,
        initialState: { ...props.initialState, visibility: "private" },
      }),
      "owner/app",
    ),
  ).toBeNull();
});

it("links only retained files and requests only the public default branch", async () => {
  const fetcher = vi.fn(
    async () =>
      new Response(html(), {
        headers: { "Content-Type": "text/html" },
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const signal = new AbortController().signal;
  expect(
    await loadPublishedDiagram({ ...repo, isPrivate: true }, signal),
  ).toBeNull();
  expect(
    await loadPublishedDiagram({ ...repo, branch: "feature" }, signal),
  ).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  expect(
    (await loadPublishedDiagram(repo, signal))?.gitDiagram.layout.nodes[0]
      ?.href,
  ).toBe("App.xaml.cpp");
  expect(
    (await loadPublishedDiagram({ ...repo, files: [] }, signal))?.gitDiagram
      .layout.nodes[0]?.href,
  ).toBeNull();
});
