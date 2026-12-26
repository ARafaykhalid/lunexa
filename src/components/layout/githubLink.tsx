"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { z } from "zod";
import { Button, Dialog, DialogTitle, buttonClasses } from "@/components/ui";
import { GitHubSettings } from "./githubSettings";
import { GitHubAccess } from "./githubAccess";

export function GithubLink({ owner, configured }: {
  owner?: string;
  configured?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(false);
  const anonymous = owner === "anonymous";

  useEffect(() => {
    if (!anonymous || configured !== undefined) return;
    const controller = new AbortController();
    void fetch("/api/auth/session", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const session = z.object({ configured: z.boolean() }).parse(await response.json());
        if (!controller.signal.aborted) setAvailable(session.configured);
      })
      .catch(() => setAvailable(false));
    return () => controller.abort();
  }, [anonymous, configured]);

  const label = owner && !anonymous ? "Link private GitHub repositories" : "Link GitHub account";
  const content = (
    <>
      <Image
        src="/stack/github.svg"
        alt=""
        width={16}
        height={16}
        unoptimized
        className="shrink-0 invert [.light_&]:invert-0"
      />
      Link
    </>
  );
  if (anonymous && (configured ?? available)) {
    return (
      <a href="/api/auth/signin" aria-label={label} title={label}
        className={buttonClasses("secondary", "sm", false, "rounded-full")}>
        {content}
      </a>
    );
  }
  return (
    <>
      <Button size="sm" variant="secondary" className="rounded-full"
        aria-label={label} title={label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {content}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} className="max-h-[85dvh] w-[min(92vw,23rem)] gap-4 overflow-y-auto rounded-2xl">
        <DialogTitle>Link GitHub</DialogTitle>
        {anonymous ? <p>GitHub sign-in unavailable.</p> :
          owner ? <GitHubAccess owner={owner} compact /> : <GitHubSettings compact />}
      </Dialog>
    </>
  );
}
