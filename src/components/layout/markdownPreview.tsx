import { syntax } from "@/components/ui";
import type { ReactNode } from "react";

function text(value: string): string {
  return value.replace(
    /&(amp|lt|gt);/g,
    (entity) => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">" })[entity] ?? entity,
  );
}
function inline(value: string): ReactNode[] {
  return value.split(/(`[^`\n]+`)/g).map((part, index) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
      <code key={index} className="rounded bg-surface-raised px-1 font-mono">
        {syntax(text(part.slice(1, -1)))}
      </code>
    ) : (
      text(part)
    ),
  );
}
/** A deliberately small Markdown subset. All content becomes React text nodes. */
export function MarkdownPreview({ markdown }: { markdown: string }) {
  const blocks: ReactNode[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  for (let index = 0; index < lines.length;) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index++;
      continue;
    }
    if (/^\s*```/.test(line)) {
      const start = index++;
      while (index < lines.length && !/^\s*```/.test(lines[index]!)) index++;
      blocks.push(
        <pre
          key={start}
          className="overflow-auto rounded-xl bg-bg p-4 font-mono text-xs leading-6"
        >
          <code>{syntax(lines.slice(start + 1, index).join("\n"))}</code>
        </pre>,
      );
      index++;
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const content = inline(heading[2]!);
      blocks.push(
        heading[1]!.length === 1 ? (
          <h2 key={index} className="text-base font-semibold">
            {content}
          </h2>
        ) : heading[1]!.length === 2 ? (
          <h3 key={index} className="text-sm font-semibold">
            {content}
          </h3>
        ) : (
          <h4 key={index} className="text-dense font-semibold">
            {content}
          </h4>
        ),
      );
      index++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const start = index;
      const items: ReactNode[] = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index] ?? "")) {
        items.push(
          <li key={index}>
            {inline(lines[index]!.replace(/^\s*[-*]\s+/, ""))}
          </li>,
        );
        index++;
      }
      blocks.push(
        <ul key={start} className="list-disc space-y-1 pl-5">
          {items}
        </ul>,
      );
      continue;
    }
    const start = index;
    const paragraph: string[] = [];
    while (
      index < lines.length &&
      (lines[index] ?? "").trim() &&
      !/^(?:\s*```|#{1,3}\s+|\s*[-*]\s+)/.test(lines[index]!)
    ) {
      paragraph.push(lines[index]!);
      index++;
    }
    blocks.push(<p key={start}>{inline(paragraph.join(" "))}</p>);
  }
  return (
    <div className="mt-5 space-y-4 break-words [&_h3]:mt-7 [&_h3]:text-fg [&_h2]:text-fg [&_code]:break-all text-dense leading-6 text-fg-secondary">
      {blocks}
    </div>
  );
}
