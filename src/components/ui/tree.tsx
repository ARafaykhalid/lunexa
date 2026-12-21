import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import {
  Tree as TreePrimitive,
  TreeItem as TreeItemPrimitive,
  type TreeProps as TreePrimitiveProps,
  type TreeItemProps as TreeItemPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { resolveRenderProp } from "./renderProp";

/* Nested groups indent one step and draw a guide line beside their rows. */
const treeClasses = "text-dense text-fg [&_[role=group]]:ml-3 [&_[role=group]]:border-l [&_[role=group]]:border-border-subtle";

/*
 * The row is a child of the item, and so is the nested group, so item state is
 * read from the item the row sits directly in. A plain descendant selector
 * would also match every row under a selected or expanded parent.
 */
const itemClasses =
  "outline-none [&:focus-visible>[data-tree-row]]:outline-2 [&:focus-visible>[data-tree-row]]:-outline-offset-2 [&:focus-visible>[data-tree-row]]:outline-accent " +
  "[&[aria-selected=true]>[data-tree-row]]:bg-accent-subtle [&[aria-selected=true]>[data-tree-row]]:text-accent-text " +
  "[&[aria-expanded=true]>[data-tree-row]_[data-chevron]]:rotate-90";

const rowClasses = "flex h-7 w-full cursor-default items-center gap-1.5 rounded-sm px-2 hover:bg-fg/6 aria-disabled:cursor-not-allowed aria-disabled:opacity-55";

export type TreeProps<M extends boolean = false> = TreePrimitiveProps<M>;

/** A keyboard-navigable outline. Give it an `aria-label`. */
export function Tree<M extends boolean = false>({ className, render, ...rest }: TreeProps<M>) {
  return <TreePrimitive className={cx(treeClasses, className)} render={resolveRenderProp(render)} {...rest} />;
}

export interface TreeItemProps extends TreeItemPrimitiveProps {
  icon?: ReactNode;
  /** Shown at the end of the row: a count, a status. */
  trailing?: ReactNode;
}

/** `label` names the item; nested `TreeItem`s go in `children`. A leaf has no children at all. */
export function TreeItem({ icon, trailing, label, children, className, render, ...rest }: TreeItemProps) {
  // ponytail: an empty array still counts as "has children"; pass none for a leaf.
  const expandable = Boolean(children);
  return (
    <TreeItemPrimitive
      className={cx(itemClasses, className)}
      render={resolveRenderProp(render)}
      label={
        <div data-tree-row className={rowClasses}>
          {expandable ? (
            <ChevronRight
              data-chevron
              aria-hidden="true"
              className="size-3.5 shrink-0 text-fg-muted transition-transform duration-150 ease-out-quart"
            />
          ) : (
            <span className="size-3.5 shrink-0" />
          )}
          {icon ? (
            <span className="flex size-4 shrink-0 items-center justify-center text-fg-muted [&_svg]:size-4">{icon}</span>
          ) : null}
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {trailing ? <span className="ml-auto flex shrink-0 items-center gap-1 text-fg-muted">{trailing}</span> : null}
        </div>
      }
      {...rest}
    >
      {children}
    </TreeItemPrimitive>
  );
}
