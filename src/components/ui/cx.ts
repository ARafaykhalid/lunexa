import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge treats `text-<value>` as a size only for sizes it knows;
 * any other value counts as a colour, so a custom size would erase the text
 * colour before it. These scales are the ones tokens.css adds to Tailwind's.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: { text: ["2xs", "dense"], shadow: ["popover", "dialog"], ease: ["out-quart"] },
  },
});

/** Joins class names and resolves Tailwind conflicts; the last write wins. */
export function cx(...classes: Array<string | false | null | undefined>): string {
  return twMerge(classes.filter(Boolean).join(" "));
}
