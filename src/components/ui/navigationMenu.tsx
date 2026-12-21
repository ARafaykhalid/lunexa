import {
  NavigationMenu as NavigationMenuPrimitive,
  NavigationMenuList as NavigationMenuListPrimitive,
  NavigationMenuItem as NavigationMenuItemPrimitive,
  NavigationMenuTrigger as NavigationMenuTriggerPrimitive,
  NavigationMenuContent as NavigationMenuContentPrimitive,
  NavigationMenuLink as NavigationMenuLinkPrimitive,
  type NavigationMenuProps as NavigationMenuPrimitiveProps,
  type NavigationMenuListProps as NavigationMenuListPrimitiveProps,
  type NavigationMenuItemProps as NavigationMenuItemPrimitiveProps,
  type NavigationMenuTriggerProps as NavigationMenuTriggerPrimitiveProps,
  type NavigationMenuContentProps as NavigationMenuContentPrimitiveProps,
  type NavigationMenuLinkProps as NavigationMenuLinkPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { surfaceMotion } from "./overlay";
import { resolveRenderProp } from "./renderProp";

export type NavigationMenuProps = NavigationMenuPrimitiveProps;

/** A row of disclosures, each opening a small panel of links. Give it an `aria-label`. */
export function NavigationMenu({ className, render, ...rest }: NavigationMenuProps) {
  return <NavigationMenuPrimitive className={cx("relative", className)} render={resolveRenderProp(render)} {...rest} />;
}

export type NavigationMenuListProps = NavigationMenuListPrimitiveProps;

export function NavigationMenuList({ className, render, ...rest }: NavigationMenuListProps) {
  return (
    <NavigationMenuListPrimitive className={cx("flex items-center gap-1", className)} render={resolveRenderProp(render)} {...rest} />
  );
}

export type NavigationMenuItemProps = NavigationMenuItemPrimitiveProps;

/** Its panel is positioned against this element. */
export function NavigationMenuItem({ className, render, ...rest }: NavigationMenuItemProps) {
  return <NavigationMenuItemPrimitive className={cx("relative", className)} render={resolveRenderProp(render)} {...rest} />;
}

export type NavigationMenuTriggerProps = NavigationMenuTriggerPrimitiveProps;

export function NavigationMenuTrigger({ className, render, ...rest }: NavigationMenuTriggerProps) {
  return (
    <NavigationMenuTriggerPrimitive
      className={cx(
        "inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-dense text-fg-secondary transition-colors duration-150 hover:bg-fg/6 hover:text-fg",
        "aria-expanded:bg-fg/6 aria-expanded:text-fg",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type NavigationMenuContentProps = NavigationMenuContentPrimitiveProps;

/** Inside `NavigationMenuItem`. It is not portalled: whatever follows it in the page needs a higher `z`. */
export function NavigationMenuContent({ className, render, ...rest }: NavigationMenuContentProps) {
  return (
    <NavigationMenuContentPrimitive
      className={cx(
        "absolute top-full left-0 z-50 mt-1 flex min-w-48 flex-col rounded-md border border-border bg-overlay p-1 text-fg shadow-popover outline-none",
        surfaceMotion,
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type NavigationMenuLinkProps = NavigationMenuLinkPrimitiveProps;

export function NavigationMenuLink({ className, render, ...rest }: NavigationMenuLinkProps) {
  return (
    <li>
      <NavigationMenuLinkPrimitive
        className={cx(
          "flex h-7 items-center rounded-sm px-2 text-dense text-fg outline-none hover:bg-fg/6 aria-current:font-medium aria-current:text-accent-text",
          className,
        )}
        render={resolveRenderProp(render)}
        {...rest}
      />
    </li>
  );
}
