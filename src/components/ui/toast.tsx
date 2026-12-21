"use client";

import { X } from "lucide-react";
import {
  ToastProvider as ToastProviderPrimitive,
  ToastViewport as ToastViewportPrimitive,
  type ToastProviderProps as ToastProviderPrimitiveProps,
} from "@toloxia-beta/react-primitives";

export { useToast } from "@toloxia-beta/react-primitives";
export type { ToastOptions } from "@toloxia-beta/react-primitives";

export type ToastProviderProps = ToastProviderPrimitiveProps;

/**
 * Mount once, in the root layout, around the app: `useToast()` only works
 * inside it. The primitive draws each toast and takes no classes for that, so
 * the toast itself is styled in `styles/components.css`.
 */
export function Toaster(props: ToastProviderProps) {
  return (
    <ToastProviderPrimitive
      // ponytail: no cap on purpose. A dismissed toast stays in the queue, and once
      // `max` of them pile up the capacity rule removes the next toast shown instead
      // of an old one, which silences toasts for the rest of the session.
      max={Number.MAX_SAFE_INTEGER}
      closeLabel={
        <>
          <X aria-hidden="true" className="size-3.5" />
          <span className="sr-only">Dismiss</span>
        </>
      }
      {...props}
    >
      {props.children}
      {/*
       * Wrapped, not replaced: the primitive builds the toasts into its default
       * element only, so a `render` element here would come out empty.
       */}
      <div className="fixed right-4 bottom-4 z-70 w-80 max-w-[calc(100vw-2rem)] [&>[role=region]]:flex [&>[role=region]]:flex-col [&>[role=region]]:gap-2 [&>[role=region]]:outline-none">
        <ToastViewportPrimitive />
      </div>
    </ToastProviderPrimitive>
  );
}
