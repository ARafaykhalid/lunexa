import { expect, it, vi } from "vitest";
import { generateDiagram, streamedDiagramExplanations } from "./diagram";

it("drops nodes and edges without references to the source sent to the model", async () => {
  const files = [
    {
      path: "src/server.ts",
      content: "export function server() { return api(); }\nfunction api() {}",
    },
  ];
  const cite = { path: "src/server.ts", startLine: 1, endLine: 1 };
  const generate = vi.fn().mockResolvedValue(
    JSON.stringify({
      title: "Service",
      explanation: [{ text: "Requests enter the server.", citations: [cite] }],
      nodes: [
        {
          id: "server",
          label: "Server",
          description: "Runs the service",
          citations: [cite],
        },
        {
          id: "invented",
          label: "Queue",
          description: "No evidence",
          citations: [{ ...cite, path: "missing.ts" }],
        },
      ],
      edges: [
        { from: "server", to: "invented", label: "sends", citations: [cite] },
      ],
    }),
  );
  const result = await generateDiagram(files, generate);
  expect(result.nodes.map((node) => node.id)).toEqual(["server"]);
  expect(result.edges).toEqual([]);
});

it("streams complete explanation claims once and only when their citations are valid", () => {
  const context = [{ path: "src/server.ts", startLine: 4, endLine: 7, text: "server source" }];
  const claim = {
    text: "The server handles incoming requests.",
    citations: [{ path: "src/server.ts", startLine: 4, endLine: 5 }],
  };
  const invalid = {
    text: "The service uses a queue.",
    citations: [{ path: "missing.ts", startLine: 1, endLine: 1 }],
  };
  const prefix = `{"explanation":[${JSON.stringify(claim)},`;
  const seen = new Set<number>();
  expect(streamedDiagramExplanations(prefix, context, seen)).toEqual([claim]);
  const complete = `{"explanation":[${JSON.stringify(claim)},${JSON.stringify(invalid)}]}`;
  expect(streamedDiagramExplanations(complete, context, seen)).toEqual([]);
});
