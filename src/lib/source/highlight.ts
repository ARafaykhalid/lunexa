import "server-only";
import type { BundledLanguage } from "shiki/bundle/full";

export type TokenKind = "plain" | "keyword" | "string" | "comment" | "number";
export interface SourceToken {
  text: string;
  kind: TokenKind;
}
const languages: Record<string, BundledLanguage> = {
  sql: "sql",
  graphql: "graphql",
  xml: "xml",
  xaml: "xml",
  svg: "xml",
  toml: "toml",
  ini: "ini",
  vue: "vue",
  svelte: "svelte",
  swift: "swift",
  dart: "dart",
  scss: "scss",
  less: "less",
  hpp: "cpp",
  bash: "shellscript",
  zsh: "shellscript",
  ps1: "powershell",
  dockerfile: "dockerfile",
  lua: "lua",
  ts: "typescript",
  tsx: "tsx",
  js: "javascript",
  jsx: "jsx",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  jsonc: "jsonc",
  md: "markdown",
  css: "css",
  html: "html",
  py: "python",
  go: "go",
  rs: "rust",
  sh: "shellscript",
  yml: "yaml",
  yaml: "yaml",
  java: "java",
  kt: "kotlin",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cs: "csharp",
  rb: "ruby",
  php: "php",
};

/** Tokenize small supported files only; UI renders token text as React children, never HTML. */
export async function highlightSource(
  path: string,
  content: string,
): Promise<SourceToken[][] | null> {
  const extension = path.split("/").at(-1)?.split(".").at(-1)?.toLowerCase();
  const lang =
    extension && Object.hasOwn(languages, extension)
      ? languages[extension]
      : undefined;
  if (!lang || content.length > 30_000 || content.split("\n").length > 2_000)
    return null;
  try {
    const { codeToTokens } = await import("shiki/bundle/full");
    const normalized = content.replace(/\r\n/g, "\n");
    const result = await codeToTokens(normalized, {
      lang,
      theme: "github-dark",
      includeExplanation: "scopeName",
      tokenizeMaxLineLength: 1000,
      tokenizeTimeLimit: 1000,
    });
    let count = 0;
    const lines = result.tokens.map((line) =>
      line.map((token): SourceToken => {
        count++;
        const scopes =
          token.explanation?.flatMap((item) =>
            item.scopes.map((scope) => scope.scopeName),
          ) ?? [];
        const kind: TokenKind = scopes.some((scope) =>
          scope.startsWith("comment"),
        )
          ? "comment"
          : scopes.some((scope) => scope.startsWith("string"))
            ? "string"
            : scopes.some((scope) => scope.startsWith("constant.numeric"))
              ? "number"
              : scopes.some(
                    (scope) =>
                      scope.startsWith("keyword") ||
                      scope.startsWith("storage"),
                  )
                ? "keyword"
                : "plain";
        return { text: token.content, kind };
      }),
    );
    if (
      count > 20_000 ||
      lines
        .map((line) => line.map((token) => token.text).join(""))
        .join("\n") !== normalized
    )
      return null;
    return lines;
  } catch {
    return null;
  }
}
