"use client";

import type { ReactNode } from "react";
import {
  AlertDialog as AlertDialogPrimitive,
  DialogPortal,
  DialogBackdrop as DialogBackdropPrimitive,
  DialogContent as DialogContentPrimitive,
} from "@toloxia-beta/react-primitives";
import { buttonClasses } from "./buttonClasses";
import { Button } from "./button";
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  overlayBackdropClasses,
} from "./dialog";
import { cx } from "./cx";
import { surfaceMotion } from "./overlay";

export interface AlertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Anything that has to be read before deciding. */
  children?: ReactNode;
  confirmLabel: string;
  onConfirm?: () => void;
  /** The confirmation destroys something: it reads as the danger action. */
  destructive?: boolean;
  cancelLabel?: string;
}

/** A question with two answers. It never closes from a press outside or from its backdrop. */
export function AlertDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  onConfirm,
  destructive = false,
  cancelLabel = "Cancel",
}: AlertDialogProps) {
  return (
    <AlertDialogPrimitive open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogBackdropPrimitive className={overlayBackdropClasses()} />
        <DialogContentPrimitive
          className={cx(
            "fixed top-1/2 left-1/2 z-50 flex w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3",
            "rounded-lg border border-border bg-overlay p-5 text-fg shadow-dialog outline-none",
            surfaceMotion,
          )}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
          <DialogFooter>
            <DialogClose className={buttonClasses("secondary")}>{cancelLabel}</DialogClose>
            <Button
              variant={destructive ? "danger" : "primary"}
              onClick={() => {
                onConfirm?.();
                onOpenChange(false);
              }}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContentPrimitive>
      </DialogPortal>
    </AlertDialogPrimitive>
  );
}
