import type { SourceFile } from "./facts";
import { buildImportGraph } from "./importGraph";
import { findCycles } from "./cycles";
import { findDuplicateBlocks } from "./duplicates";

export interface HealthFinding {
  path: string;
  line: number;
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  confidence: "high" | "medium" | "low";
  suggestion: string;
  related?: { path: string; line: number };
}
export interface HealthReport {
  score: number | null;
  files: number;
  findings: HealthFinding[];
  truncated: boolean;
  checksPartial: boolean;
}
const severityWeight = { high: 4, medium: 2, low: 1 } as const;
const confidenceWeight = { high: 1, medium: 0.6, low: 0.3 } as const;

/** Limited, explicitly heuristic checks; scores describe only these checks. */
export function analyzeHealth(files: SourceFile[]): HealthReport {
  const findings: HealthFinding[] = [];
  let weightedScore = 0;
  let totalLines = 0;
  let checkedFiles = 0;
  const duplicates = findDuplicateBlocks(files);
  const duplicatesByPath = new Map<string, typeof duplicates.blocks>();
  for (const block of duplicates.blocks) {
    const entries = duplicatesByPath.get(block.path) ?? [];
    entries.push(block);
    duplicatesByPath.set(block.path, entries);
  }
  const graph = buildImportGraph(files);
  const cycles = findCycles(graph.nodes, graph.edges);
  const membership = new Map<string, number>();
  cycles.forEach((cycle, index) =>
    cycle.forEach((path) => membership.set(path, index)),
  );
  const cycleEdge = new Map<string, number>();
  for (const edge of graph.edges) {
    const group = membership.get(edge.from);
    if (
      group !== undefined &&
      group === membership.get(edge.to) &&
      !cycleEdge.has(edge.from)
    )
      cycleEdge.set(edge.from, edge.line);
  }
  for (const file of files) {
    if (
      file.content === undefined ||
      !/\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|c|cc|cpp|h|cs|rb|php|sh)$/i.test(
        file.path,
      )
    )
      continue;
    const lines = file.content.split(/\r?\n/);
    if (file.content.endsWith("\n")) lines.pop();
    const own: HealthFinding[] = [];
    const add = (
      line: number,
      title: string,
      description: string,
      severity: HealthFinding["severity"],
      confidence: HealthFinding["confidence"],
      suggestion: string,
    ) =>
      own.push({
        path: file.path,
        line,
        title,
        description,
        severity,
        confidence,
        suggestion,
      });
    for (const block of duplicatesByPath.get(file.path) ?? []) {
      own.push({
        path: file.path,
        line: block.line,
        title: "Potential duplicate block",
        description:
          "A normalized six-line block also appears in another file.",
        severity: "low",
        confidence: "medium",
        suggestion:
          "Review the two blocks and consider sharing behavior if appropriate.",
        related: { path: block.otherPath, line: block.otherLine },
      });
    }
    const cycleLine = cycleEdge.get(file.path);
    if (cycleLine)
      add(
        cycleLine,
        "Potential circular dependency",
        "Heuristic import parsing found a cycle involving this file.",
        "medium",
        "low",
        "Review the import chain and consider extracting shared responsibilities.",
      );
    if (lines.length > 500)
      add(
        1,
        "Large file",
        `This file has ${lines.length} lines.`,
        "low",
        "high",
        "Consider splitting distinct responsibilities when it improves navigation.",
      );
    let firstLongLine = 0;
    let longLineCount = 0;
    lines.forEach((line, index) => {
      if (line.length > 300) { longLineCount++; if (!firstLongLine) firstLongLine = index + 1; }
    });
    if (longLineCount)
      add(
        firstLongLine,
        "Long source lines",
        `${longLineCount} ${longLineCount === 1 ? "line contains" : "lines contain"} more than 300 characters, including whitespace.`,
        "low",
        "high",
        "Review whether wrapping or splitting these lines would improve readability.",
      );
    let conflictStart: number | undefined;
    let conflictSeparator = false;
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i]!;
      if (/^<{7} .+\s*$/.test(text)) { conflictStart = i + 1; conflictSeparator = false; }
      else if (conflictStart && /^={7}\s*$/.test(text)) conflictSeparator = true;
      else if (conflictStart && conflictSeparator && /^>{7} .+\s*$/.test(text)) {
        add(
          conflictStart,
          "Conflict marker text",
          "This file contains a complete sequence of standalone merge-conflict marker lines. The text may be intentional.",
          "medium",
          "high",
          "Review the marked lines and resolve them if they are an unfinished merge.",
        );
        conflictStart = undefined;
        conflictSeparator = false;
      }
    }
    const isJs = /\.(?:[cm]?[jt]sx?)$/i.test(file.path);
    const identifiers = new Map<string, number>();
    if (isJs)
      for (const match of file.content.matchAll(/\b[A-Za-z_$][\w$]*\b/g))
        identifiers.set(match[0], (identifiers.get(match[0]) ?? 0) + 1);
    let decisionCount = 0;
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i]!;
      decisionCount += (text.match(/\b(?:if|for|while|case|catch)\b/g) ?? [])
        .length;
      if (/\b(?:eval|exec)\s*\(/.test(text) && !/^\s*(?:\/\/|#|\*)/.test(text))
        add(
          i + 1,
          "Dynamic code execution",
          "A potential dynamic code execution call was found. This pattern can have legitimate uses.",
          "high",
          "low",
          "Review whether untrusted input can reach this call and whether a safer API is available.",
        );
      if (
        /\.(?:ts|tsx)$/i.test(file.path) &&
        /(?:\b(?:as\s+any|:\s*any)\b|@ts-ignore\b)/.test(text)
      )
        add(
          i + 1,
          "Type checking escape",
          "A potential TypeScript type-checking escape was found.",
          "low",
          "medium",
          "Review whether a narrower type or a documented exception is appropriate.",
        );
      if (/\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(text))
        add(
          i + 1,
          "Empty catch block",
          "A potentially empty catch block was found.",
          "medium",
          "low",
          "Review whether the error should be handled, reported, or explicitly documented.",
        );
      if (isJs) {
        const importMatch =
          /^\s*import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["']/.exec(text);
        if (importMatch)
          for (const item of importMatch[1]!.split(",")) {
            const name = item
              .trim()
              .replace(/^type\s+/, "")
              .split(/\s+as\s+/)
              .at(-1);
            if (
              name &&
              /^[A-Za-z_$][\w$]*$/.test(name) &&
              identifiers.get(name) === 1
            )
              add(
                i + 1,
                "Possibly unused import",
                `The imported name ${name} appears only once in this file.`,
                "low",
                "low",
                "Confirm whether the import is used before removing it.",
              );
          }
        if (
          /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class)\s+[A-Za-z_$][\w$]*/.test(
            text,
          )
        ) {
          const previous = lines
            .slice(Math.max(0, i - 3), i)
            .reverse()
            .find((line) => line.trim().length > 0);
          if (!previous || !/^\s*(?:\/\/|\/\*|\*)/.test(previous))
            add(
              i + 1,
              "No nearby documentation comment",
              "An exported declaration has no nearby comment. Documentation may exist elsewhere.",
              "low",
              "low",
              "Consider documenting the public behavior and constraints where useful.",
            );
        }
      }
    }
    if (decisionCount > 50)
      add(
        1,
        "Many decision keywords",
        `The file contains ${decisionCount} decision keywords. This is a rough text count, not measured cyclomatic complexity.`,
        "medium",
        "low",
        "Review complex paths and consider smaller units with focused tests.",
      );
    const points = own.reduce(
      (total, finding) =>
        total +
        severityWeight[finding.severity] * confidenceWeight[finding.confidence],
      0,
    );
    const kloc = Math.max(lines.length / 1000, 0.1);
    const score = 100 * (1 - Math.min(1, points / (50 * kloc)));
    weightedScore += score * lines.length;
    totalLines += lines.length;
    checkedFiles++;
    findings.push(...own);
  }
  findings.sort(
    (a, b) =>
      severityWeight[b.severity] - severityWeight[a.severity] ||
      a.path.localeCompare(b.path) ||
      a.line - b.line,
  );
  return {
    score: totalLines ? Math.round(weightedScore / totalLines) : null,
    files: checkedFiles,
    findings: findings.slice(0, 1000),
    truncated: findings.length > 1000,
    checksPartial: duplicates.partial,
  };
}
