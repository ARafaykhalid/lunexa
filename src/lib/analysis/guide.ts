import { deriveFacts, type SourceFile } from "./facts";
import { exclusionReason, sanitizeEnvironmentExample } from "@/lib/indexing/exclusions";
import { findNodeAtLocation, getNodeValue, parseTree } from "jsonc-parser";

/** Generate only material present in imported files; values from environment examples are never included. */
export function createOnboardingGuide(
  name: string,
  branch: string,
  files: SourceFile[],
): string {
  const safeFiles = files.filter((file) => {
    const name = file.path.split("/").at(-1) ?? "";
    if ((/^\.env/i.test(name) && name.toLowerCase() !== ".env.example") || exclusionReason(file.path, 0) !== null || file.excluded || file.content === undefined) return false;
    return exclusionReason(file.path, new TextEncoder().encode(file.content).byteLength) === null && !file.content.includes("\0");
  });
  const facts = deriveFacts(safeFiles);
  const clean = (value: string) =>
    value.replace(/[\r\n`]/g, " ").replace(/[<>]/g, "");
  const cite = (path: string, line: number) => `\`${clean(path)}:${line}\``;
  const section = (title: string, items: string[]) => {
    if (items.length) lines.push(`## ${title}`, "", ...items, "");
  };
  const lines = [
    `# Onboarding: ${clean(name)}`,
    "",
    `Source branch: ${clean(branch)}`,
    "",
    "This guide is derived from retained repository files; sections appear when matching evidence is available.",
    "",
    "## Repository",
    "",
    `- Readable retained files: ${facts.included}.`,
    `- File types (by extension): ${facts.languages.length ? facts.languages.map((item) => `${item.name}: ${item.files}`).join(", ") : "none recognized"}.`,
    "",
  ];
  const readme = safeFiles.find(
    (file) =>
      file.content !== undefined && /^readme(?:\.[^/]*)?$/i.test(file.path),
  );
  const heading = (pattern: RegExp): string[] => safeFiles.flatMap((file) => {
    if (!/(?:^|\/)readme(?:\.[^/]*)?$/i.test(file.path) || !file.content) return [];
    let fence: string | undefined;
    return file.content.split(/\r?\n/).flatMap((line, index) => {
      const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
      if (marker) {
        if (!fence) fence = marker;
        else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
        return [];
      }
      return !fence && /^\s{0,3}#{1,6}\s+/.test(line) && pattern.test(line.replace(/^\s*#+\s*/, "")) ? [`- See ${cite(file.path, index + 1)}.`] : [];
    });
  });
  const introduction = readme?.content ? [`- Start with ${cite(readme.path, 1)}.`] : [];
  section("Introduction", introduction);
  const prerequisites = heading(/\b(?:prerequisites?|requirements?|dependencies)\b/i);
  const installation = heading(/\b(?:installation|installing|getting started|setup|set up)\b/i);
  const architecture = heading(/\b(?:architecture|structure|design|components)\b/i);
  const workflows = heading(/\b(?:workflow|development|usage|testing|contributing)\b/i);
  const scripts: string[] = [];
  for (const manifest of facts.manifests) {
    const file = safeFiles.find((item) => item.path === manifest.path);
    if (!file?.content) continue;
    const tree = parseTree(file.content);
    if (!tree) continue;
    const engines = findNodeAtLocation(tree, ["engines"]);
    const engineValues: unknown = engines ? getNodeValue(engines) : undefined;
    if (engines && typeof engineValues === "object" && engineValues !== null && !Array.isArray(engineValues) && Object.values(engineValues).some((value) => typeof value === "string" && value.trim()))
      prerequisites.push(`- Review the declared runtime requirements in ${cite(file.path, file.content.slice(0, engines.offset).split("\n").length)}.`);
    for (const script of manifest.scripts) {
      const node = findNodeAtLocation(tree, ["scripts", script.name]);
      if (!node || getNodeValue(node) !== script.command) continue;
      const line = file.content.slice(0, node.offset).split("\n").length;
      const entry = `- \`${clean(script.name)}\`: \`${clean(script.command)}\` — ${cite(file.path, line)}`;
      scripts.push(entry);
      if (/^(?:dev|start|test|lint|build|check|format)(?::|$)/i.test(script.name)) workflows.push(entry);
    }
  }
  for (const file of safeFiles) {
    if (!file.content) continue;
    const runtimeFile = /^(?:\.nvmrc|\.node-version|\.tool-versions)$/i.test(file.path);
    const containerFile = /^(?:Dockerfile|Containerfile)$/i.test(file.path);
    if (!runtimeFile && !containerFile) continue;
    const index = file.content.split(/\r?\n/).findIndex((line) => containerFile ? /^\s*FROM\s+\S/i.test(line) : Boolean(line.trim()) && !/^\s*#/.test(line));
    if (index >= 0) prerequisites.push(`- Review the runtime or container configuration in ${cite(file.path, index + 1)}.`);
  }
  section("Prerequisites", prerequisites);
  section("Installation", installation);
  const examples = safeFiles.filter((file) =>
    /(?:^|\/)\.env\.example$/i.test(file.path) &&
    file.content !== undefined && !file.excluded &&
    exclusionReason(file.path, new TextEncoder().encode(file.content).byteLength) === null,
  ).sort((a, b) => a.path.localeCompare(b.path));
  if (examples.length) {
    lines.push("## Environment setup", "", "Variable names found in environment examples (values and comments are omitted):", "");
    for (const example of examples) {
      lines.push(`Source: \`${clean(example.path)}\``, "");
      const seen = new Set<string>();
      const names = sanitizeEnvironmentExample(example.path, example.content!).split("\n").flatMap((line, index) => {
        const match = /^([A-Za-z_][A-Za-z0-9_]*)=$/.exec(line);
        if (!match?.[1] || seen.has(match[1])) return [];
        seen.add(match[1]);
        return [`- \`${match[1]}\` — \`${clean(example.path)}:${index + 1}\``];
      });
      lines.push(...(names.length ? names : ["- No variable assignments found."]), "");
    }
  }
  section("Commands", scripts);
  const recommended = [
    ...(readme?.content ? [readme.path] : []),
    ...facts.manifests.map((item) => item.path),
    ...facts.entryPoints,
    ...facts.apiRoutes,
  ].filter((path, index, paths) => paths.indexOf(path) === index)
    .filter((path) => safeFiles.some((file) => file.path === path && Boolean(file.content)))
    .slice(0, 12);
  section("Files to read first", recommended.map((path, index) => `${index + 1}. Read ${cite(path, 1)}.`));
  for (const path of [...facts.entryPoints, ...facts.apiRoutes].slice(0, 8)) {
    if (safeFiles.some((file) => file.path === path && Boolean(file.content)))
      architecture.push(`- Inspect ${cite(path, 1)} for implementation details.`);
  }
  section("Architecture", architecture);
  for (const file of safeFiles) {
    if (!/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(file.path) || !file.content) continue;
    const line = file.content.split(/\r?\n/).findIndex((value) => /^\s*(?:on|jobs|'on'|"on")\s*:/i.test(value));
    if (line >= 0) workflows.push(`- Review the automation defined in ${cite(file.path, line + 1)}.`);
  }
  section("Common workflows", workflows);
  if (!safeFiles.length)
    lines.push(
      "No readable retained files were found.",
      "",
    );
  return lines.join("\n");
}
