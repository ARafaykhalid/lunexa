import { builtinModules } from "node:module";
import { posix } from "node:path";
import { parseTree } from "jsonc-parser";
import { z } from "zod";
import { safeSourcePath, sourceTokens, type SourceToken } from "./apiRelationships";
import type { SourceFile } from "./facts";

export const packageRelationshipSchema = z.object({ from: z.string().min(1).max(4096), line: z.number().int().positive().max(1_000_000), package: z.string().min(1).max(214), specifier: z.string().min(1).max(2048), manifest: z.string().min(1).max(4096), manifestLine: z.number().int().positive().max(1_000_000) }).strict();
export type PackageRelationship = z.infer<typeof packageRelationshipSchema>;
type Entry = { version: string; line: number } | null;
type Manifest = { path: string; entries: Map<string, Entry> };
const sections = new Set(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]);
const builtins = new Set(builtinModules.map((name) => name.replace(/^node:/, "").split("/")[0]!));
function packageName(specifier: string): string | undefined {
  if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("#") || specifier.startsWith("node:")) return;
  const parts = specifier.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) return;
  const name = specifier.startsWith("@") ? `${parts[0]}/${parts[1] ?? ""}` : parts[0]!;
  if (!/^(?:@[a-z\d][a-z\d._-]*\/[a-z\d][a-z\d._-]*|[a-z\d][a-z\d._-]*)$/i.test(name) || name.length > 214 || builtins.has(name)) return;
  return name;
}
function parseManifest(file: SourceFile): Manifest | undefined {
  if (!file.content || file.excluded !== undefined || !safeSourcePath(file.path)) return;
  try { JSON.parse(file.content); } catch { return; }
  const root = parseTree(file.content);
  if (root?.type !== "object") return;
  const lineStarts = [0];
  for (let index = 0; index < file.content.length; index++) if (file.content[index] === "\n") lineStarts.push(index + 1);
  const lineAt = (offset: number) => {
    let low = 0, high = lineStarts.length;
    while (low < high) { const middle = Math.floor((low + high) / 2); if (lineStarts[middle]! <= offset) low = middle + 1; else high = middle; }
    return low;
  };
  const entries = new Map<string, Entry>();
  const sectionCounts = new Map<string, number>();
  for (const property of root.children ?? []) {
    const section = property.children?.[0]?.value;
    if (typeof section !== "string" || !sections.has(section)) continue;
    sectionCounts.set(section, (sectionCounts.get(section) ?? 0) + 1);
  }
  if ([...sectionCounts.values()].some((count) => count > 1)) return;
  for (const property of root.children ?? []) {
    const section = property.children?.[0]?.value;
    if (typeof section !== "string" || !sections.has(section)) continue;
    const object = property.children?.[1];
    if (object?.type !== "object") return;
    for (const dependency of object.children ?? []) {
      const key = dependency.children?.[0];
      const value = dependency.children?.[1];
      if (typeof key?.value !== "string" || typeof value?.value !== "string" || packageName(key.value) !== key.value) continue;
      const version = value.value;
      const previous = entries.get(key.value);
      if (entries.has(key.value)) { entries.set(key.value, previous && previous.version === version ? previous : null); continue; }
      if (/^(?:workspace|file|link|portal):/i.test(version)) { entries.set(key.value, null); continue; }
      const line = lineAt(key.offset);
      entries.set(key.value, line <= 1_000_000 ? { version, line } : null);
    }
  }
  return { path: file.path, entries };
}
function staticSpecifiers(tokens: SourceToken[]): { specifier: string; line: number }[] {
  const result: { specifier: string; line: number }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.kind !== "word" || !["import", "export", "require"].includes(token.value) || tokens[i - 1]?.value === ".") continue;
    const next = tokens[i + 1];
    if ((token.value === "require" || token.value === "import") && next?.value === "(" && tokens[i + 2]?.kind === "string" && tokens[i + 3]?.value === ")") {
      result.push({ specifier: tokens[i + 2]!.value, line: token.line }); continue;
    }
    if (token.value === "require") continue;
    if (next?.value === "." || next?.value === "(" || (token.value === "export" && ["default", "const", "let", "var", "function", "class"].includes(next?.value ?? ""))) continue;
    if (token.value === "import" && next?.kind === "string") { result.push({ specifier: next.value, line: token.line }); continue; }
    for (let j = i + 1; j < Math.min(tokens.length, i + 80); j++) {
      if (tokens[j]!.value === ";" || tokens[j]!.line > token.line + 10) break;
      if (tokens[j]!.value === "from" && tokens[j + 1]?.kind === "string") { result.push({ specifier: tokens[j + 1]!.value, line: token.line }); break; }
    }
  }
  return result;
}
/** Match literal external imports only against the closest retained package manifest. */
export function buildPackageRelationships(files: SourceFile[]): PackageRelationship[] {
  const manifests = new Map<string, Manifest | null>();
  for (const file of files) {
    if (posix.basename(file.path) !== "package.json" || !safeSourcePath(file.path)) continue;
    const dir = posix.dirname(file.path);
    if (manifests.has(dir)) { manifests.set(dir, null); continue; }
    manifests.set(dir, parseManifest(file) ?? null);
  }
  const result: PackageRelationship[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    if (file.content === undefined || file.excluded !== undefined || !safeSourcePath(file.path) || !/\.[cm]?[jt]sx?$/i.test(file.path)) continue;
    let dir = posix.dirname(file.path);
    while (!manifests.has(dir) && dir !== ".") dir = posix.dirname(dir);
    const manifest = manifests.get(dir);
    if (!manifest) continue;
    for (const { specifier, line } of staticSpecifiers(sourceTokens(file.content))) {
      if (specifier.length > 2048 || line > 1_000_000) continue;
      const name = packageName(specifier);
      const declared = name && manifest.entries.get(name);
      if (!name || !declared) continue;
      const key = `${file.path}\0${name}\0${line}\0${specifier}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(packageRelationshipSchema.parse({ from: file.path, line, package: name, specifier, manifest: manifest.path, manifestLine: declared.line }));
    }
  }
  return result;
}
