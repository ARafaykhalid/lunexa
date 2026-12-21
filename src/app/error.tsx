"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-bg px-6 text-fg">
      <div className="max-w-md">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm leading-6 text-fg-secondary">
          The workspace could not be displayed. Try again to reload this page.
        </p>
        <Button className="mt-5" onClick={retry}>
          Try again
        </Button>
      </div>
    </main>
  );
}
