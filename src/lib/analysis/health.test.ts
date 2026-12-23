import { expect, it } from "vitest";
import { analyzeHealth } from "./health";

it("reports heuristic findings with real source lines and excludes unavailable files", () => {
  const report = analyzeHealth([
    {
      path: "src/app.ts",
      content: "const safe = 1;\nconst x: any = 2;\neval(input);",
    },
    { path: ".env", excluded: "sensitive" },
  ]);
  expect(report.files).toBe(1);
  expect(report.findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        title: "Dynamic code execution",
        line: 3,
        confidence: "low",
      }),
      expect.objectContaining({ title: "Type checking escape", line: 2 }),
    ]),
  );
  expect(report.score).toBeGreaterThanOrEqual(0);
  expect(report.score).toBeLessThan(100);
});
it("locates complete conflict-marker sequences and reports their text without asserting a merge is unfinished", () => {
  const report = analyzeHealth([{ path: "src/file.ts", content: "start\n<<<<<<< HEAD\nfirst\n=======\nsecond\n>>>>>>> branch\n" }]);
  expect(report.findings).toContainEqual(expect.objectContaining({ title: "Conflict marker text", line: 2, confidence: "high", description: expect.stringContaining("may be intentional") }));
  const incomplete = analyzeHealth([{ path: "src/file.ts", content: "<<<<<<< HEAD\nfirst\n=======\n" }]);
  expect(incomplete.findings.some((finding) => finding.title === "Conflict marker text")).toBe(false);
});
it("counts physical source lines and reports actual long-line locations", () => {
  const report = analyzeHealth([{ path: "src/file.ts", content: `short\n${"x".repeat(301)}\n${"y".repeat(301)}\n` }]);
  expect(report.findings).toContainEqual(expect.objectContaining({ title: "Long source lines", line: 2, description: expect.stringContaining("2 lines") }));
  const exactly500 = analyzeHealth([{ path: "src/file.ts", content: `${"x\n".repeat(500)}` }]);
  expect(exactly500.findings.some((finding) => finding.title === "Large file")).toBe(false);
  const over500 = analyzeHealth([{ path: "src/file.ts", content: `${"x\n".repeat(501)}` }]);
  expect(over500.findings).toContainEqual(expect.objectContaining({ title: "Large file", description: "This file has 501 lines." }));
});

it("reports potential cycles at actual import lines", () => {
  const report = analyzeHealth([
    { path: "a.ts", content: 'import "./b";' },
    { path: "b.ts", content: 'import "./a";' },
  ]);
  expect(
    report.findings.filter(
      (finding) => finding.title === "Potential circular dependency",
    ),
  ).toHaveLength(2);
  expect(report.findings[0]?.line).toBe(1);
});

it("finds type suppressions, empty catches, and potentially unused named imports", () => {
  const report = analyzeHealth([
    {
      path: "src/check.ts",
      content:
        'import { unused, used } from "./x";\n// @ts-ignore\nused();\ntry {} catch {}',
    },
  ]);
  expect(report.findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ title: "Possibly unused import", line: 1 }),
      expect.objectContaining({ title: "Type checking escape", line: 2 }),
      expect.objectContaining({ title: "Empty catch block", line: 4 }),
    ]),
  );
});
