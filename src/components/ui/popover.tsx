import type { ReactElement } from "react";
import {
  Popover as PopoverPrimitive,
  PopoverTrigger as PopoverTriggerPrimitive,
  PopoverPortal,
  PopoverContent as PopoverContentPrimitive,
  type PopoverProps as PopoverPrimitiveProps,
  type PopoverTriggerProps as PopoverTriggerPrimitiveProps,
  type PopoverContentProps as PopoverContentPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { surfaceMotion } from "./overlay";
import { resolveRenderProp } from "./renderProp";

export const popoverContentClasses = (className?: string) =>
  cx(
    "z-50 min-w-48 rounded-lg border border-border bg-overlay p-3 text-fg shadow-popover outline-none",
    surfaceMotion,
    className,
  );

export interface PopoverProps extends PopoverPrimitiveProps {
  /** The control that opens the popover. */
  trigger: ReactElement;
  className?: string;
  /** Extra props for the surface, such as `closeOnFocusOutside`. */
  contentProps?: Omit<PopoverContentPrimitiveProps, "children" | "className">;
}

/** A small anchored surface: a filter, a short form, a preview. Placed by the primitive. */
export function Popover({ trigger, className, contentProps, children, ...rest }: PopoverProps) {
  return (
    <PopoverPrimitive {...rest}>
      <PopoverTriggerPrimitive render={resolveRenderProp(trigger)} />
      <PopoverPortal>
        <PopoverContentPrimitive {...contentProps} className={popoverContentClasses(className)}>
          {children}
        </PopoverContentPrimitive>
      </PopoverPortal>
    </PopoverPrimitive>
  );
}

export type PopoverTriggerProps = PopoverTriggerPrimitiveProps;

export function PopoverTrigger({ render, ...rest }: PopoverTriggerProps) {
  return <PopoverTriggerPrimitive render={resolveRenderProp(render)} {...rest} />;
}

export type PopoverContentProps = PopoverContentPrimitiveProps;

/** For a popover assembled from parts; place it inside `PopoverPortal`. */
export function PopoverContent({ className, render, ...rest }: PopoverContentProps) {
  return (
    <PopoverContentPrimitive
      className={popoverContentClasses(className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}
