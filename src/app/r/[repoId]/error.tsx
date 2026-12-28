"use client";

import Link from "next/link";
import { Button } from "@/components/ui";

export default function RepositoryError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-bg px-6 text-fg">
      <div className="max-w-md">
        <h1 className="text-xl font-semibold">Repository unavailable</h1>
        <p role="alert" className="mt-2 text-sm leading-6 text-fg-secondary">
          The repository page could not be displayed. Try again or return to the workspace.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <Button onClick={retry}>Try again</Button>
          <Link href="/" className="text-dense text-accent-text underline underline-offset-4">Return to workspace</Link>
        </div>
      </div>
    </main>
  );
}
