import {
  Combobox as ComboboxPrimitive,
  ComboboxPortal,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxOption as ComboboxOptionPrimitive,
  type ComboboxProps as ComboboxPrimitiveProps,
  type ComboboxInputProps as ComboboxInputPrimitiveProps,
  type ComboboxContentProps as ComboboxContentPrimitiveProps,
  type ComboboxOptionProps as ComboboxOptionPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { inputClasses } from "./input";
import { resolveRenderProp } from "./renderProp";

export type ComboboxProps = ComboboxPrimitiveProps;

/**
 * An input with a list of suggestions. You render the options: filter them
 * yourself from `onInputValueChange`, or pass `filter` and render them all.
 */
export function Combobox(props: ComboboxProps) {
  return <ComboboxPrimitive {...props} />;
}

export type ComboboxInputProps = ComboboxInputPrimitiveProps;

export function ComboboxInput({ className, render, ...rest }: ComboboxInputProps) {
  return (
    <ComboboxInputPrimitive className={cx(inputClasses(className), "aria-expanded:border-border-emphasis")} render={resolveRenderProp(render)} {...rest} />
  );
}

/*
 * Nothing inside the popup may declare a CSS animation or transition. The
 * primitive gives this surface no `data-state`, so there is nothing to key an
 * exit on: with a transition anywhere inside, a closed popup would stay
 * mounted, fully visible, until the presence timer runs out.
 */
export const comboboxContentClasses = (className?: string) =>
  cx(
    "z-50 max-h-72 min-w-44 overflow-y-auto rounded-md border border-border bg-overlay p-1 text-fg shadow-popover outline-none",
    className,
  );

/** Place it inside `ComboboxPortal`. */
export function ComboboxContent({ className, render, ...rest }: ComboboxContentProps) {
  return (
    <ComboboxContentPrimitive className={comboboxContentClasses(className)} render={resolveRenderProp(render)} {...rest} />
  );
}

export type ComboboxContentProps = ComboboxContentPrimitiveProps;

export type ComboboxOptionProps = ComboboxOptionPrimitiveProps;

/** A `<div role="option">`: focus never leaves the input, so it must not take a tab stop. */
export function ComboboxOption({ className, render, ...rest }: ComboboxOptionProps) {
  return (
    <ComboboxOptionPrimitive
      className={cx(
        "flex h-8 cursor-default items-center gap-2 rounded-sm px-2 text-dense text-fg outline-none data-active:bg-fg/6 aria-disabled:opacity-55",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export { ComboboxPortal };
