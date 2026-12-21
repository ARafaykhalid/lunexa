import { Separator as SeparatorPrimitive, type SeparatorProps as SeparatorPrimitiveProps } from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";

export type SeparatorProps = SeparatorPrimitiveProps;

/** Divides neighbouring groups or sections. Decorative between two controls; a focusable one is for resizable splits. */
export function Separator({ orientation = "horizontal", className, render, ...rest }: SeparatorProps) {
  return (
    <SeparatorPrimitive
      orientation={orientation}
      className={cx(
        "shrink-0 bg-border-subtle",
        orientation === "horizontal" ? "h-px w-full" : "w-px self-stretch",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}
