"use client";

import { useRef, type ComponentProps, type ReactElement } from "react";
import { X } from "lucide-react";
import {
  Dialog as DialogPrimitive,
  DialogTrigger as DialogTriggerPrimitive,
  DialogPortal,
  DialogBackdrop as DialogBackdropPrimitive,
  DialogContent as DialogContentPrimitive,
  DialogTitle as DialogTitlePrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  DialogClose as DialogClosePrimitive,
  type DialogProps as DialogPrimitiveProps,
  type DialogTitleProps as DialogTitlePrimitiveProps,
  type DialogDescriptionProps as DialogDescriptionPrimitiveProps,
  type DialogCloseProps as DialogClosePrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./buttonClasses";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";
import { fadeMotion, surfaceMotion } from "./overlay";

export const overlayBackdropClasses = (className?: string) =>
  cx("fixed inset-0 z-40 bg-black/55", fadeMotion, className);

export const overlayCloseClasses = (className?: string) =>
  cx(buttonClasses("ghost", "sm", true), "absolute top-3 right-3 text-fg-muted hover:text-fg", className);

const surfaceClasses =
  "fixed top-1/2 left-1/2 z-50 flex w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-lg border border-border bg-overlay p-5 text-fg shadow-dialog outline-none";

export interface DialogProps extends DialogPrimitiveProps {
  /** The control that opens the dialog. Leave it out when the dialog opens from code alone. */
  trigger?: ReactElement;
  className?: string;
  /** A press on the backdrop closes the dialog. An alert dialog never dismisses that way. */
  dismissOnOutsidePress?: boolean;
  /** Names the dialog when it has no `DialogTitle`. */
  "aria-label"?: string;
  /** Off for a surface that carries its own way out, such as the command palette. */
  closeButton?: boolean;
}

/** A modal surface. Focus trap, Escape, scroll lock and focus return come from the primitive. */
export function Dialog({
  trigger,
  className,
  dismissOnOutsidePress = true,
  closeButton = true,
  "aria-label": ariaLabel,
  children,
  ...rest
}: DialogProps) {
  // The primitive reports an outside press but never dismisses. The close button is the one
  // path that works for controlled and uncontrolled use alike.
  const closeRef = useRef<HTMLSpanElement>(null);
  return (
    <DialogPrimitive {...rest}>
      {trigger ? <DialogTriggerPrimitive render={resolveRenderProp(trigger)} /> : null}
      <DialogPortal>
        <DialogBackdropPrimitive className={overlayBackdropClasses()} />
        <DialogContentPrimitive
          aria-label={ariaLabel}
          className={cx(surfaceClasses, surfaceMotion, className)}
          onPointerDownOutside={
            dismissOnOutsidePress
              ? () => closeRef.current?.querySelector("button")?.click()
              : undefined
          }
        >
          {children}
          {/* Always mounted: the outside-press path clicks this button, visible or not. */}
          <span ref={closeRef} className={closeButton ? "absolute top-3 right-3 flex" : "hidden"}>
            <DialogClosePrimitive className={overlayCloseClasses()} aria-label="Close">
              <X className="size-3.5" aria-hidden="true" />
            </DialogClosePrimitive>
          </span>
        </DialogContentPrimitive>
      </DialogPortal>
    </DialogPrimitive>
  );
}

interface TriggerStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export interface DialogCloseProps extends DialogClosePrimitiveProps, TriggerStyleProps {}

/** Inside a dialog's content: closes it, whatever its mode. */
export function DialogClose({ className, render, variant = "secondary", size = "md", ...rest }: DialogCloseProps) {
  return (
    <DialogClosePrimitive
      className={buttonClasses(variant, size, false, className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type DialogTitleProps = DialogTitlePrimitiveProps;

export function DialogTitle({ className, render, ...rest }: DialogTitleProps) {
  return (
    <DialogTitlePrimitive
      className={cx("text-base leading-6 font-semibold text-fg", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type DialogDescriptionProps = DialogDescriptionPrimitiveProps;

export function DialogDescription({ className, render, ...rest }: DialogDescriptionProps) {
  return (
    <DialogDescriptionPrimitive
      className={cx("mt-0.5 text-dense text-fg-secondary", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

/** Leaves room for the close button. */
export function DialogHeader({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("flex flex-col gap-1 pr-8", className)} {...rest} />;
}

export function DialogBody({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("text-dense text-fg-secondary", className)} {...rest} />;
}

export function DialogFooter({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("mt-2 flex justify-end gap-2", className)} {...rest} />;
}
