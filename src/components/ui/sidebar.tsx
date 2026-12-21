"use client";

import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import { Button } from "./button";
import { cx } from "./cx";
import { ScrollArea } from "./scrollArea";

const SidebarContext = createContext({ collapsed: false });

export interface SidebarProps extends ComponentProps<"aside"> {
  /** Icon-only: labels and section titles are hidden, names stay for screen readers. */
  collapsed?: boolean;
}

export function Sidebar({ collapsed = false, className, ...rest }: SidebarProps) {
  return (
    <SidebarContext.Provider value={{ collapsed }}>
      <aside
        data-collapsed={collapsed || undefined}
        className={cx(
          "flex h-full w-56 shrink-0 flex-col border-r border-border-subtle bg-surface",
          "transition-[width] duration-200 ease-out-quart",
          collapsed && "w-12",
          className,
        )}
        {...rest}
      />
    </SidebarContext.Provider>
  );
}

export function SidebarHeader({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cx(
        "flex h-12 shrink-0 items-center gap-2 border-b border-border-subtle px-3",
        className,
      )}
      {...rest}
    />
  );
}

export function SidebarContent({ className, ...rest }: ComponentProps<"div">) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <nav aria-label="Main" className={cx("flex flex-col gap-4 p-2", className)} {...rest} />
    </ScrollArea>
  );
}

export function SidebarFooter({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cx("flex shrink-0 items-center gap-2 border-t border-border-subtle p-2", className)}
      {...rest}
    />
  );
}

export function SidebarSection({
  title,
  className,
  children,
}: {
  title?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <div className={cx("flex flex-col gap-0.5", className)}>
      {title && !collapsed ? (
        <div className="px-2 pb-1 text-2xs font-medium text-fg-muted">{title}</div>
      ) : null}
      {children}
    </div>
  );
}

export interface SidebarItemProps {
  icon: ReactNode;
  label: string;
  /** Renders the item as a link. */
  href?: string;
  /** The page or view this item opens is the current one. */
  active?: boolean;
  /** Shown at the end while expanded: a count, a shortcut, a badge. */
  trailing?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}

export function SidebarItem({ icon, label, href, active = false, trailing, className, ...rest }: SidebarItemProps & { className?: string }) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <Button
      variant="ghost"
      size="sm"
      render={href ? <a href={href} aria-current={active ? "page" : undefined} /> : undefined}
      className={cx(
        "w-full justify-start gap-2.5 px-2 text-fg-secondary [&_svg]:size-4 [&_svg]:shrink-0",
        active && "bg-accent-subtle text-accent-text hover:bg-accent-subtle hover:text-accent-text",
        collapsed && "justify-center px-0",
        Boolean(trailing) && !collapsed && "pr-1.5",
        className,
      )}
      {...rest}
    >
      {icon}
      <span className={cx("truncate", collapsed && "sr-only")}>{label}</span>
      {trailing && !collapsed ? <span className="ml-auto shrink-0">{trailing}</span> : null}
    </Button>
  );
}
