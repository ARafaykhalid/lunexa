import { expect, it } from "vitest";
import { extractSymbols } from "./symbols";
it("extracts heuristic symbols with real paths and lines from supported source", () => {
  const result = extractSymbols([
    {
      path: "src/app.ts",
      content:
        "// test\nexport async function loadData() {}\ninterface User {}",
    },
    { path: "main.py", content: "class Worker:\n  def run(self): pass" },
    { path: "secret.ts", excluded: "sensitive" },
  ]);
  expect(result.symbols).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        path: "src/app.ts",
        name: "loadData",
        kind: "function",
        line: 2,
      }),
      expect.objectContaining({ path: "main.py", name: "run", line: 2 }),
    ]),
  );
  expect(result.symbols.some((symbol) => symbol.path === "secret.ts")).toBe(
    false,
  );
});
