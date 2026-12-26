"use client";

import { WorkspaceLoading, RepositoryRows } from "./workspaceLoading";

import { useEffect, useState } from "react";
import { z } from "zod";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui";
import {
  browserWorkspace,
  restoreBrowserWorkspace,
} from "@/lib/browser/workspace";
import { WorkspaceHeader, Introduction } from "./workspaceHeader";
import { RepositoryLookup } from "./repositoryLookup";
import { AccountBoundary, announceAccountChange } from "./accountBoundary";
import { GitHubAccess } from "./githubAccess";
import { GithubLink } from "./githubLink";
import { SettingsPopup } from "./settingsPopup";

const sessionSchema = z.object({
  user: z
    .object({ id: z.string().regex(/^\d{1,20}$/), login: z.string() })
    .nullable(),
  configured: z.boolean(),
});
const recentSchema = z.object({
  repositories: z.array(z.object({ name: z.string(), url: z.string() })),
});

export function BrowserWorkspace({
  settingsOpen = false,
}: {
  settingsOpen?: boolean;
}) {
  const [owner, setOwner] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const workspace = await browserWorkspace(controller.signal);
      if (new URLSearchParams(location.search).get("signin") === "connected") announceAccountChange();
      await restoreBrowserWorkspace(controller.signal, workspace.owner);
      if (!controller.signal.aborted) {
        setOwner(workspace.owner);
        setError("");
      }
    })().catch((reason: unknown) => {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not open browser storage.",
        );
    });
    return () => controller.abort();
  }, [retry]);
  if (!owner && !error) return <WorkspaceLoading />;
  if (!owner)
    return (
      <main className="mx-auto max-w-4xl p-6 text-dense text-fg-secondary">
        <p role="alert">{error}</p>
        <Button
          onClick={() => {
            setError("");
            setRetry((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </main>
    );
  return (
    <AccountBoundary owner={owner} fallback={<WorkspaceLoading />}>
      <BrowserHome key={owner} owner={owner} settingsOpen={settingsOpen} />
    </AccountBoundary>
  );
}

function BrowserHome({
  owner,
  settingsOpen,
}: {
  owner: string;
  settingsOpen: boolean;
}) {
  const [settings, setSettings] = useState(settingsOpen);
  const [session, setSession] = useState<z.infer<typeof sessionSchema> | null>(
    null,
  );
  const [recent, setRecent] = useState<
    z.infer<typeof recentSchema>["repositories"]
  >([]);
  const [loadingRecent, setLoadingRecent] = useState(owner !== "anonymous");
  const [message, setMessage] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [selected, setSelected] = useState<{ value: string; version: number }>({
    value: "",
    version: 0,
  });
  const [recentVersion, setRecentVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const headers = { "X-Lunexa-Owner": owner };
    void (async () => {
      const response = await fetch("/api/auth/session", {
        cache: "no-store",
        headers,
        signal: controller.signal,
      });
      const parsed = sessionSchema.safeParse(await response.json());
      if (
        !response.ok ||
        !parsed.success ||
        (parsed.data.user?.id ?? "anonymous") !== owner
      )
        throw new Error("The account changed. Reload the workspace.");
      setSession(parsed.data);
      if (parsed.data.user) {
        const links = await fetch("/api/recent", {
          cache: "no-store",
          headers,
          signal: controller.signal,
        });
        const parsedLinks = recentSchema.safeParse(await links.json());
        if (!links.ok || !parsedLinks.success)
          throw new Error("Could not load recent repositories.");
        setRecent(parsedLinks.data.repositories);
      }
    })().catch((reason: unknown) => {
      if (!controller.signal.aborted)
        setMessage(
          reason instanceof Error
            ? reason.message
            : "Could not load the account.",
        );
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingRecent(false);
    });
    return () => controller.abort();
  }, [owner, recentVersion]);
  async function signOut() {
    setMessage("");
    setSigningOut(true);
    announceAccountChange();
    try {
      const response = await fetch("/api/auth/session", {
        method: "DELETE",
        headers: { "X-Lunexa-Owner": owner },
      });
      if (!response.ok) throw new Error();
      announceAccountChange();
      window.location.reload();
    } catch {
      setMessage(
        "Could not confirm sign-out. Reload the workspace to check your account.",
      );
    }
  }
  async function removeRecent(repository: string) {
    setMessage("");
    try {
      const response = await fetch("/api/recent", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "X-Lunexa-Owner": owner,
        },
        body: JSON.stringify({ repository }),
      });
      if (!response.ok) throw new Error();
      setRecent((links) => links.filter((item) => item.url !== repository));
    } catch {
      setMessage("Could not remove the recent link. Try again.");
    }
  }
  if (signingOut)
    return (
      <main className="mx-auto max-w-5xl px-5 py-10">
        {message ? (
          <>
            <p role="alert">{message}</p>
            <Button onClick={() => window.location.reload()}>Reload</Button>
          </>
        ) : (
          <p role="status">Signing out…</p>
        )}
      </main>
    );
  if (!session && !message) return <WorkspaceLoading />;
  if (!session)
    return (
      <main className="mx-auto max-w-5xl px-5 py-10">
        <p role="alert">{message}</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </main>
    );
  return (
    <>
      <WorkspaceHeader>
        {session?.user ? (
          <div className="flex items-center gap-3">
            <span className="hidden max-w-40 truncate text-dense sm:block">{session.user.login}</span>
            <Button size="sm" aria-label="Sign out" className="max-sm:px-2" onClick={() => void signOut()}>
              <LogOut aria-hidden="true" className="size-4 sm:hidden" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        ) : null}
        <GithubLink owner={owner} configured={session.configured} />
        <SettingsPopup
          open={settings}
          onChange={(next) => {
            setSettings(next);
            if (!next && location.pathname === "/settings")
              history.replaceState(null, "", "/");
          }}
        >
          <p className="text-xs text-fg-secondary">
            Repository snapshots are stored in this browser.
          </p>
          {!session.configured && !session.user && <p>Sign-in unavailable.</p>}
          {session.user && <GitHubAccess owner={owner} />}
        </SettingsPopup>
      </WorkspaceHeader>
      <main className="home-grid">
        <Introduction />
        <RepositoryLookup
          diagramFirst
          key={selected.version}
          browserOwner={owner}
          initialRepository={selected.value}
          onRecentChanged={() => setRecentVersion((value) => value + 1)}
        />
        {message && (
          <p role="alert" className="mt-4 text-dense text-danger">
            {message}
          </p>
        )}
        {loadingRecent && <RepositoryRows />}
        {recent.length > 0 && (
          <section className="mt-8 border-t border-border-subtle pt-6">
            <h2 className="section-label">Recent repositories</h2>
            <ul className="mt-3 divide-y divide-border-subtle">
              {recent.map((item) => (
                <li
                  key={item.name}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="min-w-0 break-all text-dense">{item.name}</span>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setSelected((old) => ({
                          value: item.url,
                          version: old.version + 1,
                        }))
                      }
                    >
                      Use link
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${item.name} from recent repositories`}
                      onClick={() => void removeRecent(item.url)}
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
