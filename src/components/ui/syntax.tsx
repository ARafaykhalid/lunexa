import type { ReactNode } from "react";

// Plain text fallback for embedded snippets and files outside the server token budget.
const pattern =
  /\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:abstract|async|await|break|case|class|const|continue|def|default|else|enum|export|extends|false|flowchart|fn|for|from|function|if|import|in|interface|let|new|null|package|private|public|return|static|struct|switch|throw|true|try|type|var|void|while|yield|npm|npx|pnpm|yarn|git|pip|node|python|cargo|docker|run|install|build|test|start)\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_$][\w$]*(?=\()|-->|--[\w-]+/g;

export function syntax(value: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of value.matchAll(pattern)) {
    const word = match[0];
    if (start < match.index) parts.push(value.slice(start, match.index));
    const kind = /^(\/\/|#)/.test(word)
      ? "comment"
      : /^["']/.test(word)
        ? "string"
        : /^\d/.test(word)
          ? "number"
          : value[match.index + word.length] === "("
            ? "function"
            : "keyword";
    parts.push(
      <span key={match.index} data-syntax={kind}>
        {word}
      </span>,
    );
    start = match.index + word.length;
  }
  if (!start) return value;
  parts.push(value.slice(start));
  return parts;
}
