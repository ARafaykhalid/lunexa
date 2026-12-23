"use client";

import { catchError, type ErrorInfo } from "next/error";
import { Button } from "@/components/ui";

function ArchitectureFallback(_props: object, { reset }: ErrorInfo) {
  return <section aria-label="Architecture" className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
    <h1 className="text-xl font-semibold">Architecture</h1>
    <p role="alert" className="mt-3 text-dense text-danger">The architecture view could not be displayed.</p>
    <Button className="mt-4" onClick={reset}>Try again</Button>
  </section>;
}

export const ArchitectureBoundary = catchError(ArchitectureFallback);
