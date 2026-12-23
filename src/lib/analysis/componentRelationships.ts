import { z } from "zod";
import { safeSourcePath, sourceTokens, type SourceToken } from "./apiRelationships";
import { createSourceImportResolver } from "./importGraph";
import type { SourceFile } from "./facts";

export const componentRelationshipSchema = z.object({ from: z.string().min(1).max(4096), to: z.string().min(1).max(4096), line: z.number().int().positive().max(1_000_000), importLine: z.number().int().positive().max(1_000_000), component: z.string().regex(/^[A-Z][\w$]{0,199}$/) }).strict();
export type ComponentRelationship = z.infer<typeof componentRelationshipSchema>;

/** Extract conservative default and named bindings from one-line static imports. */
function importBindings(tokens: SourceToken[], fromPath: string, resolve: (from: string, specifier: string) => string | undefined): Map<string, { to: string; line: number } | null> {
  const bindings = new Map<string, { to: string; line: number } | null>();
  for (let i = 0; i < tokens.length; i++) {
    const start = tokens[i]!;
    if (start.value !== "import" || tokens[i - 1]?.value === "." || tokens[i + 1]?.value === "type" || tokens[i + 1]?.value === "(" || tokens[i + 1]?.kind === "string") continue;
    let from = i + 1;
    while (from < tokens.length && tokens[from]!.line === start.line && tokens[from]!.value !== "from" && tokens[from]!.value !== ";") from++;
    if (tokens[from]?.value !== "from" || tokens[from + 1]?.kind !== "string") continue;
    const destination = resolve(fromPath, tokens[from + 1]!.value);
    if (!destination) continue;
    const add = (name: string | undefined) => {
      if (!name || !/^[A-Z][\w$]{0,199}$/.test(name)) return;
      if (bindings.has(name)) bindings.set(name, null);
      else bindings.set(name, { to: destination, line: start.line });
    };
    let position = i + 1;
    if (tokens[position]?.kind === "word") { add(tokens[position]!.value); position++; }
    while (position < from && tokens[position]!.value !== "{") position++;
    if (tokens[position]?.value !== "{") continue;
    position++;
    while (position < from && tokens[position]!.value !== "}") {
      if (tokens[position]!.value === ",") { position++; continue; }
      const typeOnly = tokens[position]!.value === "type";
      if (typeOnly) position++;
      const original = tokens[position++];
      if (original?.kind !== "word") break;
      let local = original.value;
      if (tokens[position]?.value === "as") { position++; local = tokens[position++]?.value ?? ""; }
      if (!typeOnly) add(local);
      if (tokens[position]?.value !== "," && tokens[position]?.value !== "}") break;
    }
  }
  // A local declaration with the same name makes lexical binding ambiguous without a full AST.
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (["const", "let", "var", "function", "class"].includes(tokens[i]!.value) && bindings.has(tokens[i + 1]!.value))
      bindings.set(tokens[i + 1]!.value, null);
  }
  return bindings;
}

/** Heuristic JSX usage, grounded in a resolved local import and an opening JSX tag. */
export function buildComponentRelationships(files: SourceFile[]): ComponentRelationship[] {
  const retained = new Set(files.filter((file) => file.content !== undefined && file.excluded === undefined && safeSourcePath(file.path)).map((file) => file.path));
  const resolve = createSourceImportResolver(files);
  const result: ComponentRelationship[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    // Plain .ts files use angle brackets for type assertions; JSX is not valid there.
    if (file.content === undefined || !retained.has(file.path) || !/(?:\.tsx|\.[cm]?jsx?)$/i.test(file.path)) continue;
    const tokens = sourceTokens(file.content);
    const bindings = importBindings(tokens, file.path, resolve);
    for (let i = 0; i + 2 < tokens.length; i++) {
      if (tokens[i]!.value !== "<") continue;
      const name = tokens[i + 1]!;
      const binding = name.kind === "word" ? bindings.get(name.value) : undefined;
      if (!binding || !retained.has(binding.to) || binding.to === file.path || tokens[i + 2]?.value === ".") continue;
      const previous = tokens[i - 1];
      if (previous?.kind === "word" && !["return", "yield", "case"].includes(previous.value)) continue;
      const after = tokens[i + 2];
      if (!after || !(after.kind === "word" || after.value === "/" || after.value === ">")) continue;
      if (after.value === ">" && tokens[i + 3]?.value === "(") continue;
      if (name.line > 1_000_000 || binding.line > 1_000_000) continue;
      const key = `${file.path}\0${binding.to}\0${name.line}\0${name.value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(componentRelationshipSchema.parse({ from: file.path, to: binding.to, line: name.line, importLine: binding.line, component: name.value }));
    }
  }
  return result;
}
