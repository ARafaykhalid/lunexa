import type { ReactNode } from "react";
import { Check, Minus } from "lucide-react";
import {
  Checkbox as CheckboxPrimitive,
  type CheckboxProps as CheckboxPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";

export interface CheckboxProps extends Omit<CheckboxPrimitiveProps, "children"> {
  /** Renders the control and this text inside one `<label>`. */
  label?: ReactNode;
}

/** The primitive renders `<button role="checkbox" aria-checked>`; state is styled through `aria-checked`. */
export function checkboxClasses(className?: string): string {
  return cx(
    "group inline-flex size-3.5 shrink-0 items-center justify-center rounded-[4px]",
    "border border-border bg-surface-raised text-accent-fg transition-colors duration-150 ease-out-quart",
    "hover:border-border-emphasis aria-checked:border-accent aria-checked:bg-accent",
    "disabled:cursor-not-allowed disabled:opacity-55",
    className,
  );
}

export function Checkbox({ label, className, ...rest }: CheckboxProps) {
  const control = (
    <CheckboxPrimitive className={checkboxClasses(label ? cx("mt-[3px]", className) : className)} {...rest}>
      <Check
        aria-hidden="true"
        className="size-2.5 opacity-0 transition-opacity group-aria-checked:opacity-100"
      />
      <Minus aria-hidden="true" className="hidden size-2.5 in-[[aria-checked=mixed]]:block" />
    </CheckboxPrimitive>
  );
  if (!label) return control;
  return (
    <label className="inline-flex cursor-pointer items-start gap-2 text-dense text-fg">
      {control}
      <span>{label}</span>
    </label>
  );
}
