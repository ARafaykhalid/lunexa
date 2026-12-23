import { z } from "zod";
import type { SourceFile } from "./facts";
import { apiRouteSegments } from "./apiRoute";

export const apiRelationshipSchema = z.object({ from: z.string().min(1).max(4096), to: z.string().min(1).max(4096), line: z.number().int().positive().max(1_000_000), path: z.string().max(2048).regex(/^\/api(?:\/|$)/) }).strict();
export type ApiRelationship = z.infer<typeof apiRelationshipSchema>;
export type SourceToken = { kind: "word" | "string" | "punct"; value: string; line: number };
export function safeSourcePath(path: string) {
  return path.length <= 4096 && !path.startsWith("/") && !path.includes("\\") && !/[\x00-\x1f\x7f]/.test(path) && !path.split("/").some((part) => !part || part === "." || part === "..");
}

/** Small lexer: ignore comments and string contents; escaped or interpolated literals are not resolved. */
export function sourceTokens(source: string): SourceToken[] {
  const result: SourceToken[] = [];
  let index = 0, line = 1;
  while (index < source.length) {
    const char = source[index]!;
    if (char === "\n") { line++; index++; continue; }
    if (/\s/.test(char)) { index++; continue; }
    if (char === "/" && source[index + 1] === "/") { while (index < source.length && source[index] !== "\n") index++; continue; }
    if (char === "/" && source[index + 1] === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) { if (source[index] === "\n") line++; index++; }
      index += 2; continue;
    }
    if (char === "/" && (!result.length || ["(", "=", ":", ",", "[", "!", "?", "return", "=>"].includes(result.at(-1)!.value))) {
      index++; let inClass = false;
      while (index < source.length && source[index] !== "\n") {
        const part = source[index++]!;
        if (part === "\\") { index++; continue; }
        if (part === "[") inClass = true;
        if (part === "]") inClass = false;
        if (part === "/" && !inClass) break;
      }
      while (index < source.length && /[a-z]/i.test(source[index]!)) index++;
      result.push({ kind: "punct", value: "regex", line }); continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      const startLine = line; let value = "", unsafe = false, closed = false; index++;
      while (index < source.length) {
        const next = source[index++]!;
        if (next === "\n") line++;
        if (next === "\\") { unsafe = true; if (source[index] === "\n") line++; index++; continue; }
        if (next === char) { closed = true; break; }
        if (char === "`" && next === "$" && source[index] === "{") unsafe = true;
        value += next;
      }
      if (closed && !unsafe) result.push({ kind: "string", value, line: startLine });
      else result.push({ kind: "punct", value: "?", line: startLine });
      continue;
    }
    if (/[a-zA-Z_$]/.test(char)) {
      const start = index++;
      while (index < source.length && /[\w$]/.test(source[index]!)) index++;
      result.push({ kind: "word", value: source.slice(start, index), line }); continue;
    }
    result.push({ kind: "punct", value: char, line }); index++;
  }
  return result;
}
/** Resolve only unambiguous literal calls to retained Next route files. */
export function buildApiRelationships(files: SourceFile[]): ApiRelationship[] {
  const routes = files.flatMap((file) => {
    if (file.content === undefined || file.excluded !== undefined || !safeSourcePath(file.path)) return [];
    const segments = apiRouteSegments(file.path);
    return segments ? [{ path: file.path, segments, specificity: segments.filter((part) => !part.startsWith("[")).length }] : [];
  });
  const buckets = new Map<string, typeof routes>();
  for (const route of routes) {
    const first = route.segments[1]?.startsWith("[") ? "*" : (route.segments[1] ?? "");
    const key = `${route.segments.length}:${first}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(route);
    buckets.set(key, bucket);
  }
  const result: ApiRelationship[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    if (file.content === undefined || file.excluded !== undefined || !safeSourcePath(file.path) || !/\.[cm]?[jt]sx?$/i.test(file.path)) continue;
    const input = sourceTokens(file.content);
    for (let i = 0; i + 2 < input.length; i++) {
      if (input[i]!.kind !== "word" || !["fetch", "request"].includes(input[i]!.value) || input[i + 1]!.value !== "(" || input[i + 2]!.kind !== "string" || ![",", ")"].includes(input[i + 3]?.value ?? "")) continue;
      const callPath = input[i + 2]!.value.split(/[?#]/, 1)[0]!;
      if (callPath.length > 2048 || !/^\/api(?:\/[a-z\d_./~-]+)?$/i.test(callPath) || callPath.includes("//") || callPath.split("/").some((part) => part === "." || part === "..")) continue;
      const parts = callPath.slice(1).split("/");
      const candidates = [...(buckets.get(`${parts.length}:${parts[1] ?? ""}`) ?? []), ...(buckets.get(`${parts.length}:*`) ?? [])];
      const matches = candidates.filter((route) => route.segments.every((part, j) => /^\[[a-z\d_]+\]$/i.test(part) || part === parts[j])).sort((a, b) => b.specificity - a.specificity);
      const target = matches[0];
      if (!target || matches[1]?.specificity === target.specificity || target.path === file.path) continue;
      const line = input[i]!.line;
      if (line > 1_000_000) continue;
      const key = `${file.path}\0${target.path}\0${line}\0${callPath}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(apiRelationshipSchema.parse({ from: file.path, to: target.path, line, path: callPath }));
    }
  }
  return result;
}
