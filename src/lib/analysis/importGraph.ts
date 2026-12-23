import { posix } from "node:path";
import { parse, type ParseError } from "jsonc-parser";
import { z } from "zod";
import type { SourceFile } from "./facts";

export interface ImportEdge {
  from: string;
  to: string;
  line: number;
}
interface AliasConfig {
  base: string;
  entries: [string, string[]][];
}
const codeExtension = /\.(?:[cm]?[jt]sx?)$/i;
const extensions = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.jsx",
];
const configSchema = z.object({
  compilerOptions: z
    .object({
      baseUrl: z.string().max(500).optional(),
      paths: z
        .record(z.string(), z.array(z.string().max(500)).max(20))
        .optional(),
    })
    .optional(),
});
function safePath(path: string): boolean {
  return (
    path !== ".." &&
    !path.startsWith("../") &&
    !path.startsWith("/") &&
    !path.includes("\\")
  );
}
function aliasConfigs(files: SourceFile[]): Map<string, AliasConfig> {
  const configs = new Map<string, AliasConfig>();
  const candidates = files
    .filter(
      (file) =>
        file.content !== undefined &&
        file.excluded === undefined &&
        /(?:^|\/)(?:tsconfig|jsconfig)\.json$/i.test(file.path),
    )
    .sort(
      (a, b) =>
        Number(a.path.endsWith("jsconfig.json")) -
        Number(b.path.endsWith("jsconfig.json")),
    );
  for (const file of candidates) {
    const dir = posix.dirname(file.path);
    if (configs.has(dir)) continue;
    const errors: ParseError[] = [];
    const parsed = configSchema.safeParse(
      parse(file.content!, errors, {
        allowTrailingComma: true,
        disallowComments: false,
      }),
    );
    if (errors.length || !parsed.success) continue;
    const baseUrl = parsed.data.compilerOptions?.baseUrl ?? ".";
    if (baseUrl.startsWith("/") || baseUrl.includes("\\")) continue;
    const base = posix.normalize(posix.join(dir, baseUrl));
    if (!safePath(base)) continue;
    const entries = Object.entries(parsed.data.compilerOptions?.paths ?? {})
      .filter(
        ([pattern]) =>
          pattern.length <= 256 && (pattern.match(/\*/g)?.length ?? 0) <= 1,
      )
      .slice(0, 200)
      .sort((a, b) => b[0].length - a[0].length);
    configs.set(dir, { base, entries });
  }
  return configs;
}
function nearestConfig(
  path: string,
  configs: Map<string, AliasConfig>,
): AliasConfig | undefined {
  let dir = posix.dirname(path);
  for (;;) {
    const config = configs.get(dir);
    if (config) return config;
    if (dir === ".") return undefined;
    dir = posix.dirname(dir);
  }
}
function resolveCandidate(
  target: string,
  paths: Set<string>,
): string | undefined {
  if (!safePath(target)) return undefined;
  const aliases: string[] = [];
  if (/\.js$/i.test(target))
    aliases.push(target.slice(0, -3) + ".ts", target.slice(0, -3) + ".tsx");
  if (/\.mjs$/i.test(target)) aliases.push(target.slice(0, -4) + ".mts");
  if (/\.cjs$/i.test(target)) aliases.push(target.slice(0, -4) + ".cts");
  return [
    target,
    ...aliases,
    ...extensions.slice(1).map((extension) => target + extension),
  ].find((candidate) => paths.has(candidate));
}
function resolveImport(
  from: string,
  specifier: string,
  paths: Set<string>,
  config?: AliasConfig,
): string | undefined {
  if (specifier.startsWith("./") || specifier.startsWith("../"))
    return resolveCandidate(
      posix.normalize(posix.join(posix.dirname(from), specifier)),
      paths,
    );
  if (!config) return undefined;
  for (const [pattern, targets] of config.entries) {
    const star = pattern.indexOf("*");
    let capture = "";
    if (star < 0) {
      if (specifier !== pattern) continue;
    } else {
      const prefix = pattern.slice(0, star);
      const suffix = pattern.slice(star + 1);
      if (
        !specifier.startsWith(prefix) ||
        !specifier.endsWith(suffix) ||
        specifier.length < prefix.length + suffix.length
      )
        continue;
      capture = specifier.slice(
        prefix.length,
        specifier.length - suffix.length,
      );
    }
    for (const entry of targets) {
      if (entry.startsWith("/") || entry.includes("\\")) continue;
      const target = posix.normalize(
        posix.join(config.base, entry.replace("*", capture)),
      );
      const resolved = resolveCandidate(target, paths);
      if (resolved) return resolved;
    }
  }
  return undefined;
}
/** Resolve a specifier only against retained source files and the nearest valid alias config. */
export function createSourceImportResolver(files: SourceFile[]) {
  const paths = new Set(
    files
      .filter(
        (file) =>
          file.content !== undefined &&
          file.excluded === undefined &&
          codeExtension.test(file.path) &&
          safePath(file.path),
      )
      .map((file) => file.path),
  );
  const configs = aliasConfigs(files);
  return (from: string, specifier: string) =>
    resolveImport(from, specifier, paths, nearestConfig(from, configs));
}
/** Best-effort literal JS/TS imports. Labels remain heuristic in the UI. */
/** Resolve only literal imports backed by a unique retained Python module. */
function pythonImports(files: SourceFile[]) {
  const paths = new Set(files.map((file) => file.path));
  const modules = new Map<string, string | null>();
  for (const path of paths) {
    const name = path.replace(/\.py$/, "").replace(/\/__init$/, "");
    for (const key of new Set([name, name.replace(/^src\//, "")]))
      modules.set(key, modules.has(key) ? null : path);
  }
  const edges: ImportEdge[] = [];
  for (const file of files) {
    const lines = file.content!.split(/\r?\n/);
    lines.forEach((line, index) => {
      const match = /^\s*(?:from\s+([.\w]+)\s+)?import\s+(.+)$/.exec(line);
      if (!match) return;
      const prefix = match[1] ?? "";
      const dots = prefix.match(/^\.+/)?.[0].length ?? 0;
      const parents = file.path.split("/").slice(0, -1);
      if (dots > parents.length) return;
      const base = [
        ...(dots ? parents.slice(0, parents.length - dots + 1) : []),
        ...prefix.slice(dots).split(".").filter(Boolean),
      ].join("/");
      const seen = new Set<string>();
      for (const item of match[2]!.split("#")[0]!.split(",")) {
        const name = /^\s*\(?\s*([\w.]+|\*)/.exec(item)?.[1];
        if (!name) continue;
        const target =
          modules.get(
            [base, name.replaceAll(".", "/")].filter(Boolean).join("/"),
          ) ?? (prefix ? modules.get(base) : null);
        if (target && target !== file.path && !seen.has(target)) {
          edges.push({ from: file.path, to: target, line: index + 1 });
          seen.add(target);
        }
      }
    });
  }
  return edges;
}

export function buildImportGraph(files: SourceFile[]): {
  nodes: string[];
  edges: ImportEdge[];
} {
  const readable = files.filter(
    (file) =>
      file.content !== undefined && !file.excluded && safePath(file.path),
  );
  const python = readable.filter((file) => file.path.endsWith(".py"));
  const eligible = readable.filter((file) => codeExtension.test(file.path));
  const paths = new Set(eligible.map((file) => file.path));
  const configs = aliasConfigs(files);
  const edges: ImportEdge[] = [];
  const seen = new Set<string>();
  for (const file of eligible) {
    const config = nearestConfig(file.path, configs);
    const lines = file.content!.split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]!;
      if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) continue;
      const matches = line.matchAll(
        /\b(?:import\s*(?:[^"'\n]*?\sfrom\s*)?|export\s+[^"'\n]*?\sfrom\s*|require\s*\(|import\s*\()\s*["']([^"']+)["']/g,
      );
      for (const match of matches) {
        const destination = resolveImport(file.path, match[1]!, paths, config);
        if (destination && destination !== file.path) {
          const key = `${file.path}\0${destination}\0${index + 1}`;
          if (!seen.has(key)) {
            seen.add(key);
            edges.push({ from: file.path, to: destination, line: index + 1 });
          }
        }
      }
    }
  }
  return {
    nodes: [...eligible, ...python].map((file) => file.path).sort(),
    edges: [...edges, ...pythonImports(python)],
  };
}
