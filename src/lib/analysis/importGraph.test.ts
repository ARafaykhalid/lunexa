import { expect, it } from "vitest";
import { buildImportGraph } from "./importGraph";

it("resolves literal relative JS/TS imports against real imported files", () => {
  const graph = buildImportGraph([
    {
      path: "src/a.ts",
      content:
        'import { x } from "./lib";\n// import "./hidden"\nexport { y } from "./lib";',
    },
    { path: "src/lib/index.ts", content: "export const x = 1;" },
    { path: "src/hidden.ts", content: "" },
    { path: "secret.ts", excluded: "sensitive" },
  ]);
  expect(graph.edges).toEqual([
    { from: "src/a.ts", to: "src/lib/index.ts", line: 1 },
    { from: "src/a.ts", to: "src/lib/index.ts", line: 3 },
  ]);
  expect(graph.nodes).not.toContain("secret.ts");
});
it("resolves JSONC path aliases and TypeScript sources referenced by .js imports", () => {
  const files = [
    {
      path: "tsconfig.json",
      content:
        '{ // aliases\n "compilerOptions": { "paths": { "@/*": ["./src/*"], }, }, }',
    },
    {
      path: "src/main.ts",
      content: 'import { util } from "@/util";\nimport "./other.js";',
    },
    { path: "src/util.ts", content: "export const util = 1" },
    { path: "src/other.ts", content: "" },
  ];
  expect(buildImportGraph(files).edges).toEqual([
    { from: "src/main.ts", to: "src/util.ts", line: 1 },
    { from: "src/main.ts", to: "src/other.ts", line: 2 },
  ]);
});

it("resolves local Python packages and relative imports without inventing external files", () => {
  const graph = buildImportGraph([
    {path:"src/site/main.py",content:"from . import routes\nimport os"},
    {path:"src/site/routes.py",content:"from site.db import connect"},
    {path:"src/site/db.py",content:"def connect(): pass"},
  ]);
  expect(graph.edges).toEqual([
    {from:"src/site/main.py",to:"src/site/routes.py",line:1},
    {from:"src/site/routes.py",to:"src/site/db.py",line:1},
  ]);
});
