import type { ComponentProps } from "react";
import { cx } from "./cx";

/** A placeholder for content that is still loading. Decorative: hidden from assistive technology. */
export function Skeleton({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div aria-hidden="true" className={cx("animate-pulse rounded-md bg-surface-raised", className)} {...rest} />
  );
}
