import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

export interface EmptyStateProps extends ComponentProps<"div"> {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  /** Usually one button: the single next step. */
  action?: ReactNode;
}

/** What a view shows when it has nothing to list yet. Always offers the way forward. */
export function EmptyState({ icon, title, description, action, className, ...rest }: EmptyStateProps) {
  return (
    <div
      className={cx("flex flex-col items-center justify-center px-6 py-12 text-center", className)}
      {...rest}
    >
      {icon ? (
        <div className="mb-3 flex size-10 items-center justify-center rounded-lg border border-border bg-surface-raised text-fg-muted [&>svg]:size-5">
          {icon}
        </div>
      ) : null}
      <h3 className="text-dense font-medium text-fg">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-dense text-fg-secondary">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
