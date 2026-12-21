"use client";

import { createContext, useContext, type ReactElement, type ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import {
  Menu as MenuPrimitive,
  MenuTrigger as MenuTriggerPrimitive,
  MenuPortal,
  MenuContent as MenuContentPrimitive,
  MenuItem as MenuItemPrimitive,
  MenuCheckboxItem as MenuCheckboxItemPrimitive,
  MenuRadioGroup as MenuRadioGroupPrimitive,
  MenuRadioItem as MenuRadioItemPrimitive,
  MenuGroup as MenuGroupPrimitive,
  MenuLabel as MenuLabelPrimitive,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuSub as MenuSubPrimitive,
  MenuSubTrigger as MenuSubTriggerPrimitive,
  MenuSubContent as MenuSubContentPrimitive,
  ContextMenu as ContextMenuPrimitive,
  ContextMenuTrigger as ContextMenuTriggerPrimitive,
  ContextMenuPortal,
  ContextMenuContent as ContextMenuContentPrimitive,
  type MenuProps as MenuPrimitiveProps,
  type MenuTriggerProps as MenuTriggerPrimitiveProps,
  type MenuContentProps as MenuContentPrimitiveProps,
  type MenuItemProps as MenuItemPrimitiveProps,
  type MenuCheckboxItemProps as MenuCheckboxItemPrimitiveProps,
  type MenuRadioGroupProps as MenuRadioGroupPrimitiveProps,
  type MenuRadioItemProps as MenuRadioItemPrimitiveProps,
  type MenuGroupProps as MenuGroupPrimitiveProps,
  type MenuLabelProps as MenuLabelPrimitiveProps,
  type MenuSeparatorProps as MenuSeparatorPrimitiveProps,
  type MenuSubProps as MenuSubPrimitiveProps,
  type MenuSubTriggerProps as MenuSubTriggerPrimitiveProps,
  type MenuSubContentProps as MenuSubContentPrimitiveProps,
  type ContextMenuProps as ContextMenuPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./buttonClasses";
import { cx } from "./cx";
import { surfaceMotion } from "./overlay";
import { resolveRenderProp } from "./renderProp";

export const menuContentClasses = (className?: string) =>
  cx(
    "z-50 min-w-44 rounded-md border border-border bg-overlay p-1 text-fg shadow-popover outline-none",
    surfaceMotion,
    className,
  );

/* Items highlight on hover and on focus: the menu moves focus with the arrow keys but not with the pointer. */
const itemClasses =
  "group flex h-7 w-full cursor-default items-center gap-2 rounded-sm px-2 text-dense text-fg outline-none hover:bg-fg/6 focus:bg-fg/6";
const slotClasses = "flex size-4 shrink-0 items-center justify-center [&_svg]:size-3.5";

/* Set by a menu with `icons`: every item keeps the column, so labels line up when only some have an icon. */
const IconColumn = createContext(false);

function Shortcut({ children }: { children: ReactNode }) {
  return <span className="ml-4 shrink-0 text-2xs text-fg-muted">{children}</span>;
}

export interface DropdownMenuProps extends MenuPrimitiveProps {
  /** The control that opens the menu. */
  trigger: ReactElement;
  /** Keep the icon column on every item. */
  icons?: boolean;
  className?: string;
  /** Extra props for the surface, such as a maximum height. */
  contentProps?: Omit<MenuContentPrimitiveProps, "children" | "className">;
}

/** A short list of actions anchored to a control. */
export function DropdownMenu({ trigger, icons = false, className, contentProps, children, ...rest }: DropdownMenuProps) {
  return (
    <MenuPrimitive {...rest}>
      <MenuTriggerPrimitive render={resolveRenderProp(trigger)} />
      <MenuPortal>
        <MenuContentPrimitive {...contentProps} className={menuContentClasses(className)}>
          <IconColumn.Provider value={icons}>{children}</IconColumn.Provider>
        </MenuContentPrimitive>
      </MenuPortal>
    </MenuPrimitive>
  );
}

interface TriggerStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** For a menu assembled from parts, inside `Menu`. */
export interface MenuTriggerProps extends MenuTriggerPrimitiveProps, TriggerStyleProps {}

export function MenuTrigger({
  className,
  render,
  variant = "secondary",
  size = "md",
  ...rest
}: MenuTriggerProps) {
  return (
    <MenuTriggerPrimitive
      className={buttonClasses(variant, size, false, className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type MenuContentProps = MenuContentPrimitiveProps;

/** Place it inside `MenuPortal`. */
export function MenuContent({ className, render, ...rest }: MenuContentProps) {
  return <MenuContentPrimitive className={menuContentClasses(className)} render={resolveRenderProp(render)} {...rest} />;
}

export interface MenuItemProps extends MenuItemPrimitiveProps {
  icon?: ReactNode;
  /** A key hint at the end of the row. */
  shortcut?: ReactNode;
  /** Reads as a destructive action. */
  danger?: boolean;
}

/** Runs `onSelect`, then the menu closes. */
export function MenuItem({ icon, shortcut, danger = false, className, render, children, ...rest }: MenuItemProps) {
  const column = useContext(IconColumn);
  return (
    <MenuItemPrimitive
      className={cx(itemClasses, danger && "text-danger hover:bg-danger-subtle focus:bg-danger-subtle", className)}
      render={resolveRenderProp(render)}
      {...rest}
    >
      {icon || column ? (
        <span className={cx(slotClasses, danger ? "text-danger" : "text-fg-muted")}>{icon}</span>
      ) : null}
      <span className="flex-1 truncate">{children}</span>
      {shortcut ? <Shortcut>{shortcut}</Shortcut> : null}
    </MenuItemPrimitive>
  );
}

export interface MenuCheckboxItemProps extends MenuCheckboxItemPrimitiveProps {
  shortcut?: ReactNode;
}

/** Toggles, then closes the nearest menu. */
export function MenuCheckboxItem({ shortcut, className, render, children, ...rest }: MenuCheckboxItemProps) {
  return (
    <MenuCheckboxItemPrimitive className={cx(itemClasses, className)} render={resolveRenderProp(render)} {...rest}>
      <span className={cx(slotClasses, "text-accent-text")}>
        <Check aria-hidden="true" className="size-3.5 opacity-0 group-aria-checked:opacity-100" />
      </span>
      <span className="flex-1 truncate">{children}</span>
      {shortcut ? <Shortcut>{shortcut}</Shortcut> : null}
    </MenuCheckboxItemPrimitive>
  );
}

export type MenuRadioGroupProps = MenuRadioGroupPrimitiveProps;
export const MenuRadioGroup = MenuRadioGroupPrimitive;

export interface MenuRadioItemProps extends MenuRadioItemPrimitiveProps {
  shortcut?: ReactNode;
}

/** Picks its group's value, then closes the nearest menu. */
export function MenuRadioItem({ shortcut, className, render, children, ...rest }: MenuRadioItemProps) {
  return (
    <MenuRadioItemPrimitive className={cx(itemClasses, className)} render={resolveRenderProp(render)} {...rest}>
      <span className={cx(slotClasses, "text-accent-text")}>
        <span className="size-1.5 rounded-full bg-current opacity-0 group-aria-checked:opacity-100" />
      </span>
      <span className="flex-1 truncate">{children}</span>
      {shortcut ? <Shortcut>{shortcut}</Shortcut> : null}
    </MenuRadioItemPrimitive>
  );
}

export type MenuGroupProps = MenuGroupPrimitiveProps;

/** A set of items. Name it with `aria-label`. */
export function MenuGroup({ className, render, ...rest }: MenuGroupProps) {
  return <MenuGroupPrimitive className={className} render={resolveRenderProp(render)} {...rest} />;
}

export type MenuLabelProps = MenuLabelPrimitiveProps;

export function MenuLabel({ className, render, ...rest }: MenuLabelProps) {
  return (
    <MenuLabelPrimitive
      className={cx("px-2 pt-1.5 pb-0.5 text-2xs font-medium text-fg-muted select-none", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type MenuSeparatorProps = MenuSeparatorPrimitiveProps;

export function MenuSeparator({ className, render, ...rest }: MenuSeparatorProps) {
  return (
    <MenuSeparatorPrimitive
      className={cx("-mx-1 my-1 h-px border-0 bg-border-subtle", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type MenuSubProps = MenuSubPrimitiveProps;
export const MenuSub = MenuSubPrimitive;

export type MenuSubTriggerProps = MenuSubTriggerPrimitiveProps;

/** Opens on hover, click, or the forward arrow key. */
export function MenuSubTrigger({ className, render, children, ...rest }: MenuSubTriggerProps) {
  const column = useContext(IconColumn);
  return (
    <MenuSubTriggerPrimitive className={cx(itemClasses, className)} render={resolveRenderProp(render)} {...rest}>
      {column ? <span className={slotClasses} /> : null}
      <span className="flex-1 truncate">{children}</span>
      <ChevronRight aria-hidden="true" className="-mr-1 size-3.5 shrink-0 text-fg-muted" />
    </MenuSubTriggerPrimitive>
  );
}

export type MenuSubContentProps = MenuSubContentPrimitiveProps;

/** Inside `MenuSub`; the primitive portals it on its own. */
export function MenuSubContent({ className, ...rest }: MenuSubContentProps) {
  return <MenuSubContentPrimitive className={menuContentClasses(className)} {...rest} />;
}

export interface ContextMenuProps extends ContextMenuPrimitiveProps {
  /** The element that owns the menu. Make it focusable so the keyboard can open it and get focus back. */
  trigger: ReactElement;
  /** Keep the icon column on every item. */
  icons?: boolean;
  className?: string;
}

/** Opens where the pointer was: right click, long press, or Shift+F10 / the Menu key on the trigger. */
export function ContextMenu({ trigger, icons = false, className, children, ...rest }: ContextMenuProps) {
  return (
    <ContextMenuPrimitive {...rest}>
      <ContextMenuTriggerPrimitive render={resolveRenderProp(trigger)} />
      <ContextMenuPortal>
        <ContextMenuContentPrimitive className={menuContentClasses(className)}>
          <IconColumn.Provider value={icons}>{children}</IconColumn.Provider>
        </ContextMenuContentPrimitive>
      </ContextMenuPortal>
    </ContextMenuPrimitive>
  );
}

/* A context menu is the menu engine, so its items are the same parts. */
export {
  MenuItem as ContextMenuItem,
  MenuCheckboxItem as ContextMenuCheckboxItem,
  MenuRadioGroup as ContextMenuRadioGroup,
  MenuRadioItem as ContextMenuRadioItem,
  MenuGroup as ContextMenuGroup,
  MenuLabel as ContextMenuLabel,
  MenuSeparator as ContextMenuSeparator,
};
