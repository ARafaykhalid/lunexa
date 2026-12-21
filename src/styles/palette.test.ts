import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The palette is the one place colours exist as values, so it is also the one
 * place contrast can be guaranteed. This reads `tokens.css` and checks the
 * pairs the UI actually puts together, in both themes, against WCAG 2.
 */

type Rgb = [number, number, number];
type Theme = Record<string, Rgb>;

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`tokens.css has no "${selector}" block`);
  const end = css.indexOf("}", start);
  return css.slice(start, end);
}

function parse(selector: string): Theme {
  const theme: Theme = {};
  const pattern = /--([a-z-]+):\s*oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)\s*\)/g;
  for (const match of block(selector).matchAll(pattern)) {
    theme[match[1]!] = oklchToSrgb(
      Number(match[2]) / 100,
      Number(match[3]),
      Number(match[4]),
    );
  }
  return theme;
}

/** OKLCH → sRGB (Björn Ottosson's reference matrices), clamped to the gamut. */
function oklchToSrgb(L: number, C: number | undefined, H: number | undefined): Rgb {
  const a = (C ?? 0) * Math.cos(((H ?? 0) * Math.PI) / 180);
  const b = (C ?? 0) * Math.sin(((H ?? 0) * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((value) => {
    const clamped = Math.min(1, Math.max(0, value));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  }) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  const channel = (value: number) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

/** [foreground, background, minimum ratio, why] */
const pairs: Array<[string, string, number, string]> = [
  ["fg", "bg", 4.5, "body text on the canvas"],
  ["fg", "surface", 4.5, "body text on panels"],
  ["fg", "surface-raised", 4.5, "body text on raised rows, inputs and cards"],
  ["fg", "overlay", 4.5, "body text in menus and dialogs"],
  ["fg-secondary", "bg", 4.5, "secondary text on the canvas"],
  ["fg-secondary", "surface", 4.5, "secondary text on panels"],
  ["fg-secondary", "surface-raised", 4.5, "secondary text on raised surfaces"],
  ["fg-secondary", "overlay", 4.5, "secondary text in menus and dialogs"],
  ["fg-muted", "bg", 3, "placeholders and disabled text"],
  ["fg-muted", "surface", 3, "placeholders and disabled text on panels"],
  ["fg-muted", "overlay", 3, "placeholders and disabled text in menus"],
  /*
   * One accent hue, two roles. No single fill can carry white text at 4.5:1
   * and also read as text on a dark surface, so fills use `accent` and text
   * and icons use the lighter `accent-text`. `accent` itself only has to clear
   * the non-text bar where it marks things (active indicator, focus ring).
   */
  ["accent", "bg", 3, "accent as an active indicator or focus ring"],
  ["accent-fg", "accent", 4.5, "text on the primary button"],
  ["accent-fg", "accent-hover", 4.5, "text on the hovered primary button"],
  ["accent-text", "bg", 4.5, "accent text and icons on the canvas"],
  ["accent-text", "surface", 4.5, "accent text and icons on panels"],
  ["accent-text", "surface-raised", 4.5, "accent text and icons on raised surfaces"],
  ["accent-text", "overlay", 4.5, "accent text and icons in menus and dialogs"],
  ["danger", "bg", 4.5, "danger used as text"],
  ["danger", "surface", 4.5, "danger used as text on panels"],
  ["danger", "surface-raised", 4.5, "danger used as text on raised surfaces"],
  ["warning", "bg", 4.5, "warning used as text"],
  ["warning", "surface", 4.5, "warning used as text on panels"],
  ["warning", "surface-raised", 4.5, "warning used as text on raised surfaces"],
  ["success", "bg", 4.5, "success used as text"],
  ["success", "surface", 4.5, "success used as text on panels"],
  ["success", "surface-raised", 4.5, "success used as text on raised surfaces"],
  ["info", "bg", 4.5, "info used as text"],
  ["info", "surface", 4.5, "info used as text on panels"],
  ["info", "surface-raised", 4.5, "info used as text on raised surfaces"],
  ["border-emphasis", "bg", 3, "strong control borders against the canvas"],
  ["severity-high", "bg", 4.5, "high-severity label as text"],
  ["severity-high", "surface", 4.5, "high-severity label as text on panels"],
  ["severity-high", "surface-raised", 4.5, "high-severity label as text on raised surfaces"],
];

/**
 * Subtle tints are `color-mix(in oklch, var(--x) N%, transparent)`: x at N%
 * alpha, painted over whatever surface the badge or callout sits on.
 */
const tints = [...css.matchAll(/--color-([a-z-]+)-subtle:\s*color-mix\(in oklch, var\(--([a-z-]+)\) (\d+)%/g)]
  .map((match) => ({ name: match[1]!, colour: match[2]!, alpha: Number(match[3]) / 100 }));

/** Fills use `accent`, so the accent tint carries `accent-text` instead. */
const textOnTint: Record<string, string> = { accent: "accent-text" };

function over(base: Rgb, colour: Rgb, alpha: number): Rgb {
  return base.map((channel, index) => channel * (1 - alpha) + colour[index]! * alpha) as Rgb;
}

describe.each([":root", ".light"])("palette contrast in %s", (selector) => {
  const theme = parse(selector);

  it("defines every colour the pairs reference", () => {
    for (const [foreground, background] of pairs) {
      expect(theme[foreground], `${selector} --${foreground}`).toBeDefined();
      expect(theme[background], `${selector} --${background}`).toBeDefined();
    }
  });

  for (const [foreground, background, minimum, why] of pairs) {
    it(`${foreground} on ${background} reaches ${minimum}:1 (${why})`, () => {
      const ratio = contrast(theme[foreground]!, theme[background]!);
      expect(ratio, `${selector}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
    });
  }

  for (const { name, colour, alpha } of tints) {
    const text = textOnTint[name] ?? colour;
    for (const surface of ["bg", "surface", "surface-raised"]) {
      it(`${text} on the ${name} tint over ${surface} reaches 4.5:1 (badges and callouts)`, () => {
        const ratio = contrast(theme[text]!, over(theme[surface]!, theme[colour]!, alpha));
        expect(ratio, `${selector}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
