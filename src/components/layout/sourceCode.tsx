"use client";

import { syntax } from "@/components/ui";
import { Fragment, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { SourceToken, TokenKind } from "@/lib/source/highlight";

const tokenClasses: Record<TokenKind, string> = {
  plain: "text-fg",
  keyword: "font-semibold text-fg",
  string: "text-fg-secondary",
  comment: "text-fg-muted italic",
  number: "text-fg-secondary",
};
export function SourceCode({
  content,
  line,
  endLine,
  tokens,
}: {
  content: string;
  line: number | null;
  endLine: number | null;
  tokens?: SourceToken[][];
}) {
  const target = useRef<HTMLElement>(null);
  const lines = useMemo(() => content.split("\n"), [content]);
  const numbers = useMemo(
    () => lines.map((_, index) => String(index + 1)).join("\n"),
    [lines],
  );
  const tokenLines = useMemo(() => {
    if (
      !tokens ||
      tokens
        .map((row) => row.map((token) => token.text).join(""))
        .join("\n") !== content.replace(/\r\n/g, "\n")
    )
      return null;
    return tokens.map((row, rowIndex) => (
      <Fragment key={rowIndex}>
        {row.map((token, index) => (
          <span key={index} data-syntax={token.kind} className={tokenClasses[token.kind]}>
            {token.text}
          </span>
        ))}
      </Fragment>
    ));
  }, [tokens, content]);
  useEffect(() => {
    if (target.current?.getClientRects().length)
      target.current.scrollIntoView({ block: "center", inline: "nearest" });
  }, [content, line, endLine]);
  function renderLines(start: number, end: number): ReactNode {
    if (!tokenLines) return syntax(lines.slice(start, end).join("\n"));
    return tokenLines.slice(start, end).map((row, index) => (
      <Fragment key={start + index}>
        {index > 0 && "\n"}
        {row}
      </Fragment>
    ));
  }
  const validLine = line !== null && line > 0 && line <= lines.length;
  const end = validLine
    ? Math.min(Math.max(line, endLine ?? line), lines.length)
    : 0;
  return (
    <div className="flex min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-5">
      <pre
        aria-hidden="true"
        className="sticky left-0 mr-4 shrink-0 border-r border-border-subtle bg-bg pr-3 text-right text-fg-muted select-none"
      >
        {numbers}
      </pre>
      <pre className="min-w-max text-fg">
        <code>
          {validLine ? (
            <>
              {renderLines(0, line - 1)}
              {line > 1 && "\n"}
              <mark ref={target} className="bg-accent-subtle text-fg">
                {renderLines(line - 1, end) || " "}
              </mark>
              {end < lines.length && "\n"}
              {renderLines(end, lines.length)}
            </>
          ) : (
            renderLines(0, lines.length)
          )}
        </code>
      </pre>
    </div>
  );
}
