import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button, Dialog, DialogTitle } from "@/components/ui";

export function ReferenceDialog({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      className="max-h-[80dvh] overflow-auto rounded-3xl p-6"
      trigger={
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 rounded-full bg-surface-raised"
        >
          {title}
          <ArrowUpRight aria-hidden className="size-3.5" />
        </Button>
      }
    >
      <DialogTitle>{title}</DialogTitle>
      <div className="text-dense leading-6 text-fg-secondary">{children}</div>
    </Dialog>
  );
}
