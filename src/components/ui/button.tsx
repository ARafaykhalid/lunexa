"use client";

// A client boundary on purpose: the primitive attaches a click handler when it
// is disabled, which a Server Component cannot render.
import type { ReactNode } from "react";
import { Button as ButtonPrimitive, type ButtonProps as ButtonPrimitiveProps } from "@toloxia-beta/react-primitives";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./buttonClasses";
import { Spinner } from "./spinner";
import { resolveRenderProp } from "./renderProp";

export type { ButtonSize, ButtonVariant } from "./buttonClasses";

export interface ButtonProps extends ButtonPrimitiveProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  /** Shows a spinner and disables the button. */
  loading?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  iconOnly = false,
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  render,
  ...rest
}: ButtonProps) {
  const renderElement = resolveRenderProp(render);
  return (
    <ButtonPrimitive
      type={type}
      className={buttonClasses(variant, size, iconOnly, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
      render={renderElement}
    >
      {loading ? <Spinner /> : null}
      {children}
    </ButtonPrimitive>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, "iconOnly" | "children"> {
  /** Accessible name; an icon-only button is unnamed without it. */
  label: string;
  children: ReactNode;
}

export function IconButton({ label, children, ...rest }: IconButtonProps) {
  return (
    <Button iconOnly aria-label={label} {...rest}>
      {children}
    </Button>
  );
}
