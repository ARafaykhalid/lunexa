import type { ComponentProps } from "react";
import { cx } from "./cx";

export type BadgeVariant =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "outline";

const variantClass: Record<BadgeVariant, string> = {
  neutral: "border-border-subtle bg-surface-raised text-fg-secondary",
  accent: "border-transparent bg-accent-subtle text-accent-text",
  success: "border-transparent bg-success-subtle text-success",
  warning: "border-transparent bg-warning-subtle text-warning",
  danger: "border-transparent bg-danger-subtle text-danger",
  info: "border-transparent bg-info-subtle text-info",
  outline: "border-border bg-transparent text-fg-secondary",
};

export interface BadgeProps extends ComponentProps<"span"> {
  variant?: BadgeVariant;
}

/** A short status or category label. It is not a control. */
export function Badge({ variant = "neutral", className, ...rest }: BadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-2 text-2xs font-medium whitespace-nowrap",
        variantClass[variant],
        className,
      )}
      {...rest}
    />
  );
}
