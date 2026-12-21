import { Textarea as TextareaPrimitive, type TextareaProps as TextareaPrimitiveProps } from "@toloxia-beta/react-primitives";
import { cx } from "./cx";

export interface TextareaProps extends TextareaPrimitiveProps {
  /** Paints the danger border and sets `aria-invalid`. */
  invalid?: boolean;
}

export function Textarea({ invalid, className, ...rest }: TextareaProps) {
  return (
    <TextareaPrimitive
      className={cx(
        "block min-h-0 w-full resize-y rounded-md border border-border bg-surface-raised px-2.5 py-1.5",
        "text-dense leading-5 text-fg transition-colors duration-150 ease-out-quart",
        "placeholder:text-fg-muted hover:border-border-emphasis aria-invalid:border-danger",
        "disabled:cursor-not-allowed disabled:opacity-55",
        className,
      )}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}
