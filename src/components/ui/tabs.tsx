import {
  Tabs as TabsPrimitive,
  TabsList as TabsListPrimitive,
  TabsTrigger as TabsTriggerPrimitive,
  TabsContent as TabsContentPrimitive,
  type TabsProps as TabsPrimitiveProps,
  type TabsListProps as TabsListPrimitiveProps,
  type TabsTriggerProps as TabsTriggerPrimitiveProps,
  type TabsContentProps as TabsContentPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";

export interface TabsProps extends TabsPrimitiveProps {
  className?: string;
}

/** Tabs: roving focus, arrow keys, automatic or manual activation. State is `aria-selected`. */
export function Tabs({ className, ...rest }: TabsProps) {
  return (
    <div className={cx("flex flex-col", className)}>
      <TabsPrimitive {...rest} />
    </div>
  );
}

export type TabsListProps = TabsListPrimitiveProps;

export function TabsList({ className, render, ...rest }: TabsListProps) {
  return (
    <TabsListPrimitive
      className={cx("flex items-center gap-1 border-b border-border-subtle", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type TabsTriggerProps = TabsTriggerPrimitiveProps;

export function TabsTrigger({ className, render, ...rest }: TabsTriggerProps) {
  return (
    <TabsTriggerPrimitive
      className={cx(
        "relative -mb-px h-8 shrink-0 border-b-2 border-transparent px-3",
        "text-dense font-medium text-fg-secondary transition-colors duration-150 ease-out-quart hover:text-fg",
        "aria-selected:border-b-accent aria-selected:text-fg",
        "aria-disabled:cursor-not-allowed aria-disabled:opacity-55",
        className,
      )}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}

export type TabsContentProps = TabsContentPrimitiveProps;

export function TabsContent({ className, render, ...rest }: TabsContentProps) {
  return (
    <TabsContentPrimitive
      className={cx("min-h-0 outline-none", className)}
      render={resolveRenderProp(render)}
      {...rest}
    />
  );
}
