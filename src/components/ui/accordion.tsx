import { ChevronDown } from "lucide-react";
import {
  Accordion as AccordionPrimitive,
  AccordionItem as AccordionItemPrimitive,
  AccordionTrigger as AccordionTriggerPrimitive,
  AccordionContent as AccordionContentPrimitive,
  type AccordionProps as AccordionPrimitiveProps,
  type AccordionItemProps as AccordionItemPrimitiveProps,
  type AccordionTriggerProps as AccordionTriggerPrimitiveProps,
  type AccordionContentProps as AccordionContentPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";

export interface AccordionProps extends AccordionPrimitiveProps {
  className?: string;
}

/** Accordion: one item open (`type="single"`) or any number (`"multiple"`). */
export function Accordion({ className, ...rest }: AccordionProps) {
  return (
    <div className={cx("flex flex-col", className)}>
      <AccordionPrimitive {...rest} />
    </div>
  );
}

export interface AccordionItemProps extends AccordionItemPrimitiveProps {
  className?: string;
}

export function AccordionItem({ className, ...rest }: AccordionItemProps) {
  return (
    <div className={cx("border-b border-border-subtle", className)}>
      <AccordionItemPrimitive {...rest} />
    </div>
  );
}

export type AccordionTriggerProps = AccordionTriggerPrimitiveProps;

export function AccordionTrigger({ className, render, children, ...rest }: AccordionTriggerProps) {
  return (
    <AccordionTriggerPrimitive
      className={cx(
        "group flex h-9 w-full items-center justify-between gap-2 px-1 text-left",
        "text-dense font-medium text-fg transition-colors duration-150 ease-out-quart hover:text-fg-secondary",
        "disabled:cursor-not-allowed disabled:opacity-55",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    >
      {children}
      <ChevronDown
        aria-hidden="true"
        className="size-3.5 shrink-0 text-fg-muted transition-transform duration-150 ease-out-quart group-aria-expanded:rotate-180"
      />
    </AccordionTriggerPrimitive>
  );
}

export type AccordionContentProps = AccordionContentPrimitiveProps;

export function AccordionContent({ className, render, ...rest }: AccordionContentProps) {
  return (
    <AccordionContentPrimitive
      className={cx("pb-3 text-dense text-fg-secondary", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}
