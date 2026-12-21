import type { ComponentProps } from "react";
import { cx } from "./cx";

export interface ScrollAreaProps extends ComponentProps<"div"> {
  /** Which axes scroll. Scrollbars are thin everywhere (base.css). */
  axis?: "x" | "y" | "both";
}

export function ScrollArea({ axis = "y", className, ...rest }: ScrollAreaProps) {
  return (
    <div
      className={cx(
        "min-h-0 overscroll-contain",
        axis === "x" && "overflow-x-auto overflow-y-hidden",
        axis === "y" && "overflow-y-auto overflow-x-hidden",
        axis === "both" && "overflow-auto",
        className,
      )}
      {...rest}
    />
  );
}
