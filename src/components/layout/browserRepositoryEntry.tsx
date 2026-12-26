"use client";

import { RepositoryLoading } from "./workspaceLoading";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { browserWorkspace } from "@/lib/browser/workspace";
import { RepositoryView } from "./repositoryView";
import { AccountBoundary } from "./accountBoundary";

/** Intended for a server-selected browser mode; not mounted by the active page. */
export function BrowserRepositoryEntry({ repoId }: { repoId: string }) {
  const [owner, setOwner] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void browserWorkspace(controller.signal).then((workspace) => {
      if (!controller.signal.aborted) { setOwner(workspace.owner); setError(""); }
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not open browser storage.");
    });
    return () => controller.abort();
  }, [retry]);
  if (!owner && !error) return <RepositoryLoading />;
  if (!owner) return <main className="min-h-[100dvh] bg-bg p-6 text-dense text-fg-secondary"><p role="alert">{error}</p><Button onClick={() => { setError(""); setRetry((value) => value + 1); }}>Try again</Button></main>;
  return <AccountBoundary owner={owner} fallback={<RepositoryLoading />}><RepositoryView repoId={repoId} browserOwner={owner} /></AccountBoundary>;
}
