import { expect, it } from "vitest";
import { buildPackageRelationships } from "./packageRelationships";
it("links literal imports to the nearest package manifest with source and manifest lines", () => {
  const graph = buildPackageRelationships([
    { path: "package.json", content: '{\n"dependencies": {\n"react": "^19",\n"@scope/lib": "^1"\n}\n}' },
    { path: "src/main.ts", content: 'import React from "react";\nimport { x } from "@scope/lib/utils";\nconst y = require("react/jsx-runtime");' },
    { path: "packages/web/package.json", content: '{\n"dependencies": {"other": "^2"}\n}' },
    { path: "packages/web/src/main.ts", content: 'import "react";\nexport { x } from "other";' },
  ]);
  expect(graph).toEqual([
    { from: "src/main.ts", line: 1, package: "react", specifier: "react", manifest: "package.json", manifestLine: 3 },
    { from: "src/main.ts", line: 2, package: "@scope/lib", specifier: "@scope/lib/utils", manifest: "package.json", manifestLine: 4 },
    { from: "src/main.ts", line: 3, package: "react", specifier: "react/jsx-runtime", manifest: "package.json", manifestLine: 3 },
    { from: "packages/web/src/main.ts", line: 2, package: "other", specifier: "other", manifest: "packages/web/package.json", manifestLine: 2 },
  ]);
});
it("omits builtins, relative paths, undeclared imports, comments, dynamic expressions and local workspace links", () => {
  const edges = buildPackageRelationships([
    { path: "package.json", content: '{"dependencies":{"fs":"^1","local":"workspace:*","react":"^19"}}' },
    { path: "main.ts", content: '// import "react"\nconst s = \'require("react")\';\nimport "node:fs";\nimport "fs/promises";\nimport "./react";\nimport "missing";\nimport "local";\nimport("react/" + name);\nrequire(name);' },
  ]);
  expect(edges).toEqual([]);
});
it("does not fall back to an outer manifest when the nearest one is malformed, excluded, or ambiguous", () => {
  const edges = buildPackageRelationships([
    { path: "package.json", content: '{"dependencies":{"react":"^19"}}' },
    { path: "bad/package.json", content: "{" },
    { path: "bad/a.ts", content: 'import "react"' },
    { path: "hidden/package.json", excluded: "sensitive", content: '{"dependencies":{"react":"^19"}}' },
    { path: "hidden/a.ts", content: 'import "react"' },
    { path: "conflict/package.json", content: '{"dependencies":{"react":"^19"},"devDependencies":{"react":"^18"}}' },
    { path: "conflict/a.ts", content: 'import "react"' },
  ]);
  expect(edges).toEqual([]);
});
