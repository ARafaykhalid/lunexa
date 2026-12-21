import { Input as InputPrimitive, type InputProps as InputPrimitiveProps } from "@toloxia-beta/react-primitives";
import { cx } from "./cx";

export interface InputProps extends InputPrimitiveProps {
  /** Paints the danger border and sets `aria-invalid`. */
  invalid?: boolean;
}

/** Class recipe for a single-line field. */
export function inputClasses(className?: string): string {
  return cx(
    "h-8 w-full rounded-md border border-border bg-surface-raised px-2.5 py-0",
    "text-dense text-fg transition-colors duration-150 ease-out-quart",
    "placeholder:text-fg-muted hover:border-border-emphasis aria-invalid:border-danger",
    "disabled:cursor-not-allowed disabled:opacity-55",
    className,
  );
}

export function Input({ invalid, className, ...rest }: InputProps) {
  return (
    <InputPrimitive className={inputClasses(className)} aria-invalid={invalid || undefined} {...rest} />
  );
}
