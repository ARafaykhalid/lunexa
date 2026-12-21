import { cx } from "./cx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "link";
export type ButtonSize = "sm" | "md" | "lg";

const variantClass: Record<ButtonVariant, string> = {
  primary: "rounded-full border-transparent bg-accent text-accent-fg hover:bg-accent-hover",
  secondary: "border-border bg-surface-raised text-fg hover:border-border-emphasis hover:bg-overlay",
  ghost: "border-transparent bg-transparent text-fg-secondary hover:bg-surface-raised hover:text-fg",
  outline: "border-border bg-transparent text-fg hover:border-border-emphasis hover:bg-surface-raised",
  danger: "border-danger/40 bg-danger-subtle text-danger hover:border-danger hover:bg-danger/20",
  link: "h-auto border-transparent bg-transparent px-0 text-accent-text underline-offset-4 hover:underline",
};

const sizeClass: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-2.5 text-xs",
  md: "h-9 gap-1.5 px-3 text-dense",
  lg: "h-9 gap-2 px-4 text-sm",
};

const iconOnlySizeClass: Record<ButtonSize, string> = {
  sm: "size-8",
  md: "size-9",
  lg: "size-9",
};

/**
 * Class recipe for a button. Exported so links and other elements can be
 * styled as buttons without wrapping them.
 */
export function buttonClasses(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  iconOnly = false,
  className?: string,
): string {
  return cx(
    "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md border py-0",
    "font-medium transition-transform duration-200 ease-out-quart active:scale-[.98]",
    // `aria-disabled` covers a wrapper that keeps the button focusable.
    "disabled:cursor-not-allowed disabled:opacity-55 disabled:translate-y-0",
    "aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-disabled:translate-y-0",
    variantClass[variant],
    iconOnly ? cx("gap-0 px-0", iconOnlySizeClass[size]) : sizeClass[size],
    className,
  );
}
