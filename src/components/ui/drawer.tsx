"use client";

import { useRef, type ComponentProps, type ReactElement } from "react";
import { X } from "lucide-react";
import {
  Drawer as DrawerPrimitive,
  DrawerContent as DrawerContentPrimitive,
  DrawerTrigger as DrawerTriggerPrimitive,
  DialogPortal,
  DialogBackdrop as DialogBackdropPrimitive,
  DialogTitle as DialogTitlePrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  DialogClose as DialogClosePrimitive,
  type DrawerProps as DrawerPrimitiveProps,
  type DrawerSide,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { overlayBackdropClasses, overlayCloseClasses } from "./dialog";
import { resolveRenderProp } from "./renderProp";
import { ScrollArea } from "./scrollArea";

const sideClasses: Record<DrawerSide, string> = {
  right: "inset-y-0 right-0 h-full w-[22rem] max-w-[92vw] border-l [--slide-from:100%]",
  left: "inset-y-0 left-0 h-full w-[22rem] max-w-[92vw] border-r [--slide-from:-100%]",
  top: "inset-x-0 top-0 h-[28rem] max-h-[92vh] border-b [--slide-from:0,-100%]",
  bottom: "inset-x-0 bottom-0 h-[28rem] max-h-[92vh] border-t [--slide-from:0,100%]",
};

export interface DrawerProps extends DrawerPrimitiveProps {
  /** The control that opens the drawer. */
  trigger?: ReactElement;
  side?: DrawerSide;
  className?: string;
  /** A press on the backdrop closes the drawer. */
  dismissOnOutsidePress?: boolean;
  /** Names the drawer when it has no `DrawerTitle`. */
  "aria-label"?: string;
}

/** A panel that slides in from one edge of the viewport. Same behaviour as `Dialog`. */
export function Drawer({
  trigger,
  side = "right",
  className,
  dismissOnOutsidePress = true,
  "aria-label": ariaLabel,
  children,
  ...rest
}: DrawerProps) {
  const closeRef = useRef<HTMLSpanElement>(null);
  return (
    <DrawerPrimitive side={side} {...rest}>
      {trigger ? <DrawerTriggerPrimitive render={resolveRenderProp(trigger)} /> : null}
      <DialogPortal>
        <DialogBackdropPrimitive className={overlayBackdropClasses()} />
        <DrawerContentPrimitive
          aria-label={ariaLabel}
          className={cx(
            "fixed z-50 flex flex-col bg-overlay text-fg shadow-dialog outline-none",
            "data-[state=open]:animate-slide-in data-[state=closed]:animate-slide-out data-[state=closed]:pointer-events-none",
            sideClasses[side],
            className,
          )}
          onPointerDownOutside={
            dismissOnOutsidePress
              ? () => closeRef.current?.querySelector("button")?.click()
              : undefined
          }
        >
          {children}
          <span ref={closeRef} className="absolute top-3 right-3 flex">
            <DialogClosePrimitive className={overlayCloseClasses()} aria-label="Close">
              <X className="size-3.5" aria-hidden="true" />
            </DialogClosePrimitive>
          </span>
        </DrawerContentPrimitive>
      </DialogPortal>
    </DrawerPrimitive>
  );
}

/** A wider panel from the right: the assistant's dock, a settings surface. */
export function Sheet({ className, ...rest }: Omit<DrawerProps, "side">) {
  return <Drawer side="right" className={cx("w-[26rem]", className)} {...rest} />;
}

export type DrawerTitleProps = ComponentProps<"h2">;

export function DrawerTitle({ className, ...rest }: DrawerTitleProps) {
  return <DialogTitlePrimitive className={cx("text-base leading-6 font-semibold text-fg", className)} {...rest} />;
}

export type DrawerDescriptionProps = ComponentProps<"p">;

export function DrawerDescription({ className, ...rest }: DrawerDescriptionProps) {
  return (
    <DialogDescriptionPrimitive className={cx("mt-0.5 text-dense text-fg-secondary", className)} {...rest} />
  );
}

export function DrawerHeader({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div className={cx("flex shrink-0 flex-col gap-1 border-b border-border-subtle p-4 pr-12", className)} {...rest} />
  );
}

export function DrawerBody({ className, ...rest }: ComponentProps<"div">) {
  return <ScrollArea className={cx("min-h-0 flex-1", className)} {...rest} />;
}

export function DrawerFooter({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div className={cx("flex shrink-0 items-center justify-end gap-2 border-t border-border-subtle p-3", className)} {...rest} />
  );
}
