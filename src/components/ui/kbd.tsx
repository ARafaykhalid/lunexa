import type { ComponentProps } from "react";
import { cx } from "./cx";

/** A key cap, as in a shortcut hint. */
export function Kbd({ className, ...rest }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cx(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-surface-raised px-1",
        "font-mono text-2xs font-medium text-fg-secondary",
        className,
      )}
      {...rest}
    />
  );
}
