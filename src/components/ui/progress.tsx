import { Progress as ProgressPrimitive, type ProgressProps as ProgressPrimitiveProps } from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { ProgressIndeterminate } from "./progressIndeterminate";
import { resolveRenderProp } from "./renderProp";

export interface ProgressProps extends Omit<ProgressPrimitiveProps, "value" | "children"> {
  /** 0–100. Leave it out while the total is unknown. Give it an accessible name. */
  value?: number;
}

export function Progress({ value, className, render, ...rest }: ProgressProps) {
  if (value === undefined) return <ProgressIndeterminate className={className} {...rest} />;

  const now = Math.round(Math.min(100, Math.max(0, value)));
  return (
    <ProgressPrimitive
      value={now}
      className={cx("h-1.5 w-full overflow-hidden rounded-full bg-border-subtle", className)}
      render={resolveRenderProp(render)}
      {...rest}
    >
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out-quart"
        style={{ width: `${now}%` }}
      />
    </ProgressPrimitive>
  );
}
