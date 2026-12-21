import type { ReactElement, ReactNode } from "react";
import {
  Tooltip as TooltipPrimitive,
  TooltipProvider as TooltipProviderPrimitive,
  TooltipTrigger as TooltipTriggerPrimitive,
  TooltipPortal,
  TooltipContent as TooltipContentPrimitive,
  type TooltipProps as TooltipPrimitiveProps,
  type TooltipProviderProps as TooltipProviderPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { fadeMotion } from "./overlay";
import { resolveRenderProp } from "./renderProp";

export type TooltipProviderProps = TooltipProviderPrimitiveProps;

/** Mount once, near the root: it shares the delay between tooltips so moving along a row does not flicker. */
export function TooltipProvider({ delayDuration = 300, ...rest }: TooltipProviderProps) {
  return <TooltipProviderPrimitive delayDuration={delayDuration} {...rest} />;
}

export interface TooltipProps extends Omit<TooltipPrimitiveProps, "children"> {
  content: ReactNode;
  /** The control the tip describes. */
  children: ReactElement;
  className?: string;
}

/** A short label for a control that has no visible text, or needs a hint. Not for essential information. */
export function Tooltip({ content, className, children, ...rest }: TooltipProps) {
  return (
    <TooltipPrimitive {...rest}>
      <TooltipTriggerPrimitive render={resolveRenderProp(children)} />
      <TooltipPortal>
        <TooltipContentPrimitive
          className={cx(
            "z-50 max-w-64 rounded-md border border-border bg-surface-raised px-2 py-1 text-xs text-fg shadow-popover",
            fadeMotion,
            className,
          )}
        >
          {content}
        </TooltipContentPrimitive>
      </TooltipPortal>
    </TooltipPrimitive>
  );
}
