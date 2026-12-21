import type { ComponentProps, ReactNode } from "react";
import {
  FieldRoot,
  FieldLabel,
  FieldDescription,
  FieldError,
  type FieldRootProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";

/** A bare `<label>`, for controls that are not inside a `Field`. */
export function Label({ className, ...rest }: ComponentProps<"label">) {
  return <label className={cx("block text-dense font-medium text-fg", className)} {...rest} />;
}

export interface FieldProps extends Omit<FieldRootProps, "children"> {
  label: ReactNode;
  description?: ReactNode;
  /** Shown as an alert and announced; implies `invalid`. */
  error?: ReactNode;
  /** Puts the control to the right of its label: switches, checkboxes. */
  inline?: boolean;
  className?: string;
  /** One control built from the primitives; it picks up the label, help and error wiring. */
  children: ReactNode;
}

export function Field({
  label,
  description,
  error,
  invalid,
  inline = false,
  className,
  children,
  ...rest
}: FieldProps) {
  return (
    <FieldRoot invalid={invalid ?? (error ? true : undefined)} {...rest}>
      <div className={cx(inline ? "flex items-start justify-between gap-4" : "flex flex-col gap-1.5", className)}>
        <div className="min-w-0">
          <FieldLabel className="block text-dense font-medium text-fg">{label}</FieldLabel>
          {description ? (
            <FieldDescription className="mt-0.5 text-dense text-fg-secondary">
              {description}
            </FieldDescription>
          ) : null}
          {error ? <FieldError className="mt-1 text-xs text-danger">{error}</FieldError> : null}
        </div>
        <div className={cx("flex min-h-8 items-center", inline ? "shrink-0" : "w-full")}>{children}</div>
      </div>
    </FieldRoot>
  );
}
