import type { ReactNode } from "react";

export function Section({
  title,
  notes,
  children,
}: {
  title: string;
  notes?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border-subtle py-8 first:border-t-0">
      <h2 className="text-base font-semibold tracking-tight text-fg">{title}</h2>
      {notes ? <p className="mt-0.5 text-dense text-fg-secondary">{notes}</p> : null}
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[120px_minmax(0,1fr)] items-start gap-4">
      <span className="pt-1.5 text-xs text-fg-muted">{label}</span>
      <div className="flex min-w-0 flex-wrap overflow-x-auto items-center gap-3">{children}</div>
    </div>
  );
}
