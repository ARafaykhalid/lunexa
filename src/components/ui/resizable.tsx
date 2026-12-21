import {
  ResizableGroup as ResizableGroupPrimitive,
  ResizablePanel as ResizablePanelPrimitive,
  ResizableHandle as ResizableHandlePrimitive,
  type ResizableGroupProps as ResizableGroupPrimitiveProps,
  type ResizablePanelProps as ResizablePanelPrimitiveProps,
  type ResizableHandleProps as ResizableHandlePrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";

export interface ResizableGroupProps extends ResizableGroupPrimitiveProps {
  className?: string;
}

/**
 * Sibling panels split by draggable handles; interleave `ResizablePanel` and
 * `ResizableHandle`. The primitive's element takes no classes, so the wrapper
 * carries the size and the group fills it.
 */
export function ResizableGroup({ className, ...rest }: ResizableGroupProps) {
  return (
    <div className={cx("[&>[data-direction]]:h-full [&>[data-direction]]:w-full", className)}>
      <ResizableGroupPrimitive {...rest} />
    </div>
  );
}

export type ResizablePanelProps = ResizablePanelPrimitiveProps;

export function ResizablePanel({ className, render, ...rest }: ResizablePanelProps) {
  return (
    <ResizablePanelPrimitive
      className={cx("min-h-0 min-w-0 overflow-hidden", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type ResizableHandleProps = ResizableHandlePrimitiveProps;

/*
 * A one-pixel line with a wider invisible strip around it as the drag target.
 * It reports `aria-orientation` across the group's direction, so that names the
 * edge it runs along.
 */
export function ResizableHandle({ className, render, ...rest }: ResizableHandleProps) {
  return (
    <ResizableHandlePrimitive
      className={cx(
        "relative z-10 shrink-0 bg-border-subtle transition-colors duration-150 hover:bg-border-emphasis",
        "data-dragging:bg-accent data-dragging:hover:bg-accent focus-visible:bg-accent",
        "aria-[orientation=vertical]:w-px aria-[orientation=vertical]:cursor-col-resize aria-[orientation=vertical]:before:-inset-x-1.5",
        "aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:cursor-row-resize aria-[orientation=horizontal]:before:-inset-y-1.5",
        "before:absolute",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}
