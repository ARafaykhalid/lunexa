import { z } from "zod";
import { safeSourcePath, sourceTokens, type SourceToken } from "./apiRelationships";
import type { SourceFile } from "./facts";

export const prismaRelationshipSchema = z.object({ from: z.string().min(1).max(4096), line: z.number().int().positive().max(1_000_000), client: z.string().regex(/^[A-Za-z_$][\w$]{0,199}$/), constructorLine: z.number().int().positive().max(1_000_000), model: z.string().regex(/^[A-Z][\w]{0,199}$/), schema: z.string().min(1).max(4096), modelLine: z.number().int().positive().max(1_000_000), operation: z.string().max(40) }).strict();
export type PrismaRelationship = z.infer<typeof prismaRelationshipSchema>;
const operations = new Set(["findMany", "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany", "count", "aggregate", "groupBy"]);

function prismaImports(tokens: SourceToken[]): Set<string> {
  const aliases = new Set<string>();
  const duplicates = new Set<string>();
  const declarations = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i]!.value !== "import" || tokens[i + 1]?.value !== "{") continue;
    let end = i + 2;
    while (end < tokens.length && tokens[end]!.line === tokens[i]!.line && tokens[end]!.value !== "}") end++;
    if (tokens[end]?.value !== "}" || tokens[end + 1]?.value !== "from" || tokens[end + 2]?.kind !== "string" || tokens[end + 2]?.value !== "@prisma/client") continue;
    for (let j = i + 2; j < end; j++) {
      if (tokens[j]?.value !== "PrismaClient" || tokens[j - 1]?.value === "type") continue;
      const alias = tokens[j + 1]?.value === "as" ? tokens[j + 2]?.value : "PrismaClient";
      if (!alias || !/^[A-Za-z_$][\w$]{0,199}$/.test(alias)) continue;
      if (aliases.has(alias)) duplicates.add(alias);
      else { aliases.add(alias); declarations.set(alias, tokens[j + 1]?.value === "as" ? j + 2 : j); }
    }
  }
  for (const duplicate of duplicates) aliases.delete(duplicate);
  for (let i = 0; i < tokens.length; i++) {
    const name = tokens[i]!.value;
    if (aliases.has(name) && declarations.get(name) !== i && tokens[i - 1]?.value !== "new") aliases.delete(name);
  }
  return aliases;
}

/** Detect only concrete PrismaClient/model pairs supported by retained source evidence. */
export function buildPrismaRelationships(files: SourceFile[]): PrismaRelationship[] {
  const models = new Map<string, { model: string; schema: string; line: number } | null>();
  for (const file of files) {
    if (file.content === undefined || file.excluded !== undefined || !safeSourcePath(file.path) || !/\.prisma$/i.test(file.path)) continue;
    const tokens = sourceTokens(file.content);
    let depth = 0;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;
      if (depth === 0 && token.value === "model" && /^[A-Z][\w]{0,199}$/.test(tokens[i + 1]?.value ?? "") && tokens[i + 2]?.value === "{") {
        const model = tokens[i + 1]!.value;
        const accessor = model[0]!.toLowerCase() + model.slice(1);
        if (token.line <= 1_000_000) models.set(accessor, models.has(accessor) ? null : { model, schema: file.path, line: token.line });
      }
      if (token.value === "{") depth++;
      else if (token.value === "}") depth = Math.max(0, depth - 1);
    }
  }
  const edges: PrismaRelationship[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    if (file.content === undefined || file.excluded !== undefined || !safeSourcePath(file.path) || !/\.[cm]?[jt]sx?$/i.test(file.path)) continue;
    const tokens = sourceTokens(file.content);
    const imports = prismaImports(tokens);
    if (!imports.size) continue;
    const clients = new Map<string, number | null>();
    for (let i = 0; i + 4 < tokens.length; i++) {
      if (tokens[i]!.value !== "const" || tokens[i + 1]?.kind !== "word" || tokens[i + 2]?.value !== "=" || tokens[i + 3]?.value !== "new" || !imports.has(tokens[i + 4]!.value) || tokens[i + 5]?.value !== "(") continue;
      const name = tokens[i + 1]!.value;
      if (!/^[A-Za-z_$][\w$]{0,199}$/.test(name) || tokens[i]!.line > 1_000_000) continue;
      clients.set(name, clients.has(name) ? null : tokens[i]!.line);
    }
    for (let i = 0; i < tokens.length; i++) {
      const name = tokens[i]!.value;
      if (!clients.has(name)) continue;
      const prev = tokens[i - 1]?.value, next = tokens[i + 1]?.value;
      if ((["const", "let", "var", "function", "class"].includes(prev ?? "") && !(prev === "const" && next === "=" && tokens[i + 2]?.value === "new" && imports.has(tokens[i + 3]?.value ?? ""))) || (next === "=" && prev !== "const") || (prev === "(" && next === ")" && tokens[i + 2]?.value === "=" && tokens[i + 3]?.value === ">")) clients.set(name, null);
    }
    // Parameters with a client name may shadow the binding; omit the file's ambiguous edge.
    const parens: number[] = [];
    for (let end = 0; end < tokens.length; end++) {
      if (tokens[end]!.value === "(") { parens.push(end); continue; }
      if (tokens[end]!.value !== ")") continue;
      const start = parens.pop();
      if (start === undefined) continue;
      const functionParameters = tokens[start - 1]?.value === "function" || tokens[start - 2]?.value === "function";
      const arrowParameters = tokens[end + 1]?.value === "=" && tokens[end + 2]?.value === ">";
      if (!functionParameters && !arrowParameters) continue;
      if (end - start > 256) { for (const name of clients.keys()) clients.set(name, null); continue; }
      for (let j = start + 1; j < end; j++) if (clients.has(tokens[j]!.value)) clients.set(tokens[j]!.value, null);
    }
    for (let i = 0; i + 5 < tokens.length; i++) {
      const client = tokens[i]!.value;
      const constructorLine = clients.get(client);
      if (!constructorLine || tokens[i - 1]?.value === "." || tokens[i + 1]?.value !== "." || tokens[i + 3]?.value !== "." || !operations.has(tokens[i + 4]?.value ?? "") || tokens[i + 5]?.value !== "(") continue;
      const model = models.get(tokens[i + 2]?.value ?? "");
      if (!model || tokens[i]!.line > 1_000_000) continue;
      const key = `${file.path}\0${tokens[i]!.line}\0${client}\0${model.schema}\0${model.model}\0${tokens[i + 4]!.value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push(prismaRelationshipSchema.parse({ from: file.path, line: tokens[i]!.line, client, constructorLine, model: model.model, schema: model.schema, modelLine: model.line, operation: tokens[i + 4]!.value }));
    }
  }
  return edges;
}
