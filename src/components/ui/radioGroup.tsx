import type { ReactNode } from "react";
import {
  RadioGroup as RadioGroupPrimitive,
  Radio as RadioPrimitive,
  type RadioGroupProps as RadioGroupPrimitiveProps,
  type RadioProps as RadioPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";

/** The primitive renders `<div role="radiogroup">` with roving focus and arrow-key selection. */
export function RadioGroup({ className, ...rest }: RadioGroupPrimitiveProps) {
  return <RadioGroupPrimitive className={cx("flex min-w-0 flex-col gap-2", className)} {...rest} />;
}

export interface RadioGroupItemProps extends Omit<RadioPrimitiveProps, "children"> {
  label: ReactNode;
  description?: ReactNode;
}

/** The whole row is the control: the primitive renders `<button role="radio" aria-checked>`. */
export function RadioGroupItem({ label, description, className, ...rest }: RadioGroupItemProps) {
  return (
    <RadioPrimitive
      className={cx(
        "group flex cursor-pointer items-start gap-2 text-left text-dense",
        "aria-disabled:cursor-not-allowed aria-disabled:opacity-55",
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cx(
          "mt-[3px] inline-flex size-3.5 shrink-0 items-center justify-center rounded-full",
          "border border-border bg-surface-raised transition-colors duration-150 ease-out-quart",
          "group-hover:border-border-emphasis group-aria-checked:border-accent",
        )}
      >
        <span className="size-1.5 rounded-full bg-accent opacity-0 transition-opacity group-aria-checked:opacity-100" />
      </span>
      <span className="min-w-0">
        <span className="block text-fg">{label}</span>
        {description ? <span className="block text-fg-secondary">{description}</span> : null}
      </span>
    </RadioPrimitive>
  );
}
