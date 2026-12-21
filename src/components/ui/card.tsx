import type { ComponentProps } from "react";
import { cx } from "./cx";

/** A bordered surface, for content that is genuinely separate from the page around it. */
export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("rounded-lg border border-border bg-surface", className)} {...rest} />;
}

export function CardHeader({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cx(
        "flex items-start justify-between gap-4 border-b border-border-subtle px-4 py-3",
        className,
      )}
      {...rest}
    />
  );
}

export interface CardTitleProps extends ComponentProps<"h3"> {
  /** The heading level that fits the page outline where the card sits. */
  as?: "h2" | "h3" | "h4";
}

export function CardTitle({ as: Heading = "h3", className, ...rest }: CardTitleProps) {
  return <Heading className={cx("text-dense font-semibold text-fg", className)} {...rest} />;
}

export function CardDescription({ className, ...rest }: ComponentProps<"p">) {
  return <p className={cx("mt-0.5 text-dense text-fg-secondary", className)} {...rest} />;
}

export function CardContent({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("px-4 py-3", className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cx("flex items-center gap-2 border-t border-border-subtle px-4 py-3", className)}
      {...rest}
    />
  );
}
