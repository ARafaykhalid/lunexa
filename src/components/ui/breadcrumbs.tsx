import { ChevronRight } from "lucide-react";
import {
  Breadcrumb as BreadcrumbPrimitive,
  BreadcrumbList as BreadcrumbListPrimitive,
  BreadcrumbItem as BreadcrumbItemPrimitive,
  BreadcrumbLink as BreadcrumbLinkPrimitive,
  BreadcrumbSeparator as BreadcrumbSeparatorPrimitive,
  type BreadcrumbProps as BreadcrumbPrimitiveProps,
  type BreadcrumbListProps as BreadcrumbListPrimitiveProps,
  type BreadcrumbItemProps as BreadcrumbItemPrimitiveProps,
  type BreadcrumbLinkProps as BreadcrumbLinkPrimitiveProps,
  type BreadcrumbSeparatorProps as BreadcrumbSeparatorPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";

export type BreadcrumbProps = BreadcrumbPrimitiveProps;

/** Mark the page the reader is on with `current` on its link. */
export function Breadcrumb({ className, render, ...rest }: BreadcrumbProps) {
  return <BreadcrumbPrimitive className={cx("text-dense", className)} render={resolveRenderProp(render)} {...rest} />;
}

export type BreadcrumbListProps = BreadcrumbListPrimitiveProps;

export function BreadcrumbList({ className, render, ...rest }: BreadcrumbListProps) {
  return (
    <BreadcrumbListPrimitive
      className={cx("flex flex-wrap items-center gap-1.5", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type BreadcrumbItemProps = BreadcrumbItemPrimitiveProps;

export function BreadcrumbItem({ className, render, ...rest }: BreadcrumbItemProps) {
  return <BreadcrumbItemPrimitive className={cx("inline-flex items-center gap-1.5", className)} render={resolveRenderProp(render)} {...rest} />;
}

export type BreadcrumbLinkProps = BreadcrumbLinkPrimitiveProps;

export function BreadcrumbLink({ className, render, ...rest }: BreadcrumbLinkProps) {
  return (
    <BreadcrumbLinkPrimitive
      className={cx(
        "rounded-sm text-fg-secondary outline-none transition-colors duration-150 hover:text-fg aria-current:font-medium aria-current:text-fg",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type BreadcrumbSeparatorProps = BreadcrumbSeparatorPrimitiveProps;

/** Between two items; hidden from assistive technology. */
export function BreadcrumbSeparator({ className, render, ...rest }: BreadcrumbSeparatorProps) {
  return (
    <BreadcrumbSeparatorPrimitive
      className={cx("inline-flex items-center text-fg-muted", className)}
      render={resolveRenderProp(render)}
      {...rest}
    >
      <ChevronRight aria-hidden="true" className="size-3" />
    </BreadcrumbSeparatorPrimitive>
  );
}
