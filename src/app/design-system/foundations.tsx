import { Row, Section } from "./sections";

/*
 * Class names are written out in full: Tailwind only generates the utilities
 * it can see as literal strings, so a swatch list must not build them.
 */
const surfaces: Array<[label: string, className: string]> = [
  ["Canvas", "bg-bg"],
  ["Panel", "bg-surface"],
  ["Raised", "bg-surface-raised"],
  ["Overlay", "bg-overlay"],
];

const borders: Array<[label: string, className: string]> = [
  ["Subtle", "bg-border-subtle"],
  ["Default", "bg-border"],
  ["Emphasis", "bg-border-emphasis"],
];

const text: Array<[label: string, className: string]> = [
  ["Primary", "bg-fg"],
  ["Secondary", "bg-fg-secondary"],
  ["Muted", "bg-fg-muted"],
  ["Accent text", "bg-accent-text"],
];

const meaning: Array<[label: string, className: string]> = [
  ["Danger", "bg-danger"],
  ["Warning", "bg-warning"],
  ["Success", "bg-success"],
  ["Info", "bg-info"],
  ["Severity high", "bg-severity-high"],
];

const scale: Array<[className: string, metrics: string, use: string]> = [
  ["text-2xs", "11 / 14", "Micro labels, dense table headers"],
  ["text-xs", "12 / 16", "Labels, captions, keyboard hints"],
  ["text-dense", "13 / 20", "Body text in the workspace"],
  ["text-sm", "14 / 20", "Body text, form controls"],
  ["text-base", "16 / 24", "Emphasized body, section headings"],
  ["text-lg", "18 / 28", "Titles"],
  ["text-xl", "20 / 28", "Page titles"],
  ["text-2xl", "24 / 32", "Dialog titles, the largest"],
];

export function Foundations() {
  return (
    <Section
      title="Foundations"
      notes="Tokens from src/styles/tokens.css. The contrast of every text and surface pair is checked by a test."
    >
      <Row label="Type scale">
        <div className="flex flex-col gap-2">
          {scale.map(([className, metrics, use]) => (
            <div
              key={className}
              className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_15rem] items-start gap-6"
            >
              <span className={`${className} font-medium tracking-tight text-fg`}>
                Understand any codebase.{" "}
                <span className="font-normal tracking-normal text-fg-secondary">
                  The quick brown fox jumps over the lazy dog
                </span>
              </span>
              <span className="font-mono text-2xs text-fg-muted tnum">
                <span className="block text-fg-secondary">{metrics}</span>
                {use}
              </span>
            </div>
          ))}
        </div>
      </Row>
      <Row label="Surfaces">
        {surfaces.map(([label, className]) => (
          <Swatch key={label} label={label} token={className} className={className} outline />
        ))}
      </Row>
      <Row label="Borders">
        {borders.map(([label, className]) => (
          <Swatch key={label} label={label} token={className} className={className} />
        ))}
      </Row>
      <Row label="Text">
        {text.map(([label, className]) => (
          <Swatch key={label} label={label} token={className} className={className} />
        ))}
      </Row>
      <Row label="Meaning">
        {meaning.map(([label, className]) => (
          <Swatch key={label} label={label} token={className} className={className} />
        ))}
      </Row>
      <Row label="Accent">
        <Swatch label="Fill" token="bg-accent" className="bg-accent" />
        <Swatch label="Tint" token="bg-accent-subtle" className="bg-accent-subtle" outline />
      </Row>
      <Row label="Radii">
        <div className="size-10 rounded-sm border border-border" />
        <div className="size-10 rounded-md border border-border" />
        <div className="size-10 rounded-lg border border-border" />
        <div className="size-10 rounded-full border border-border" />
        <span className="text-xs text-fg-muted">4 · 6 · 8 · full</span>
      </Row>
      <Row label="Monospace">
        <span className="rounded-sm bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-fg">
          src/lib/indexing/chunk.ts
        </span>
        <span className="font-mono text-xs text-fg-secondary tnum">
          3f2a9c1 · 1,284 lines · 42.7 kB
        </span>
      </Row>
    </Section>
  );
}

function Swatch({
  label,
  token,
  className,
  outline = false,
}: {
  label: string;
  token: string;
  className: string;
  outline?: boolean;
}) {
  return (
    <div className="flex w-28 flex-col gap-1.5">
      <span className={`size-12 rounded-md ${outline ? "border border-border" : ""} ${className}`} />
      <span className="text-2xs text-fg-secondary">{label}</span>
      <span className="font-mono text-2xs text-fg-muted">{token}</span>
    </div>
  );
}
