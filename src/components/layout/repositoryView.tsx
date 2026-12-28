"use client";

import { RepositoryLoading } from "./workspaceLoading";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Copy,
  FileText,
  GitBranch,
  Link2,
  LayoutDashboard,
  MessageSquare,
  Maximize2,
  Minimize2,
  Search,
} from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui";
import { GithubLink } from "./githubLink";
import { SettingsPopup } from "./settingsPopup";
import { RepositoryPanes } from "./repositoryPanes";
import { HeaderActions } from "./headerActions";
import { SourceSearch } from "./sourceSearch";
import { SourceCode } from "./sourceCode";
import { RepositoryOverview } from "./repositoryOverview";
import { Assistant } from "./assistant";
import { Architecture } from "./architecture";
import { ArchitectureBoundary } from "./architectureBoundary";
import { CodeHealth } from "./codeHealth";
import { OnboardingGuide } from "./onboardingGuide";
import { Documentation } from "./documentation";
import { FileTree } from "./fileTree";
import { restoreBrowserWorkspace } from "@/lib/browser/workspace";

const factsSchema = z.object({
  files: z.number(),
  included: z.number(),
  directories: z.array(z.string()),
  entryPoints: z.array(z.string()),
  apiRoutes: z.array(z.string()),
  technologies: z.array(z.string()).optional(),
  languages: z.array(z.object({ name: z.string(), files: z.number() })),
  manifests: z.array(
    z.object({
      path: z.string(),
      name: z.string().optional(),
      scripts: z.array(z.object({ name: z.string(), command: z.string() })),
      dependencies: z.number(),
      packages: z.array(z.string()).max(24).optional(),
    }),
  ),
});
const listingSchema = z.object({
  facts: factsSchema,
  repository: z.object({
    fullName: z.string(),
    defaultBranch: z.string(),
    branch: z.string().optional(),
    commitSha: z.string().optional(),
    snapshotKey: z.string().optional(),
    importedAt: z.iso.datetime(),
    isPrivate: z.boolean(),
    partial: z.boolean(),
    warnings: z.array(z.string()),
  }),
  files: z.array(
    z.object({
      path: z.string(),
      size: z.number(),
      excluded: z.string().optional(),
    }),
  ),
});
const fileSchema = z.object({
  file: z.object({
    path: z.string(),
    content: z.string().optional(),
    excluded: z.string().optional(),
    tokens: z
      .array(
        z.array(
          z.object({
            text: z.string(),
            kind: z.enum(["plain", "keyword", "string", "comment", "number"]),
          }),
        ),
      )
      .optional(),
  }),
});
type Listing = z.infer<typeof listingSchema>;
type FileData = z.infer<typeof fileSchema>["file"];

export function RepositoryView({
  repoId,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
}) {
  if (!browserOwner) return <RepositoryViewContent repoId={repoId} />;
  return (
    <BrowserRepositoryBoundary
      key={browserOwner}
      repoId={repoId}
      browserOwner={browserOwner}
    />
  );
}

function BrowserRepositoryBoundary({
  repoId,
  browserOwner,
}: {
  repoId: string;
  browserOwner: string;
}) {
  const [readyOwner, setReadyOwner] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState("");
  const [retryRestore, setRetryRestore] = useState(0);
  useEffect(() => {
    const onRecoveryFailure = (event: Event) => {
      if (
        !(event instanceof CustomEvent) ||
        event.detail?.owner !== browserOwner
      )
        return;
      setReadyOwner(null);
      setRestoreError(
        "The temporary workspace could not be refreshed. Restore it before continuing.",
      );
    };
    window.addEventListener(
      "lunexa:workspace-recovery-failed",
      onRecoveryFailure,
    );
    return () =>
      window.removeEventListener(
        "lunexa:workspace-recovery-failed",
        onRecoveryFailure,
      );
  }, [browserOwner]);
  useEffect(() => {
    const controller = new AbortController();
    void restoreBrowserWorkspace(controller.signal, browserOwner)
      .then(() => {
        if (!controller.signal.aborted) {
          setReadyOwner(browserOwner);
          setRestoreError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setRestoreError(
            error instanceof Error
              ? error.message
              : "Could not restore the browser workspace.",
          );
      });
    return () => controller.abort();
  }, [browserOwner, retryRestore]);
  if (readyOwner !== browserOwner)
    return (
      <main className="min-h-[100dvh] bg-bg p-6 text-dense text-fg-secondary">
        {restoreError ? (
          <>
            <p role="alert">{restoreError}</p>
            <Button
              onClick={() => {
                setRestoreError("");
                setRetryRestore((value) => value + 1);
              }}
            >
              Try again
            </Button>
          </>
        ) : (
          <RepositoryLoading />
        )}
      </main>
    );
  return <RepositoryViewContent repoId={repoId} browserOwner={browserOwner} />;
}

function RepositoryViewContent({
  repoId,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
}) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [selected, setSelected] = useState("");
  const [mainView, setMainView] = useState<
    "overview" | "architecture" | "health" | "guide" | "docs"
  >("overview");
  const [file, setFile] = useState<FileData | null>(null);
  const [error, setError] = useState("");
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState(false);
  const [fileRetry, setFileRetry] = useState(0);
  const [focused, setFocused] = useState(false);
  const [activePane, setActivePane] = useState("content");
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [selectedEndLine, setSelectedEndLine] = useState<number | null>(null);
  const [tool, setTool] = useState<"search" | "assistant">("assistant");
  const [copyMessage, setCopyMessage] = useState("");
  const [assistantReference, setAssistantReference] = useState<{
    path: string;
    line?: number;
    id: number;
  }>();
  useEffect(() => {
    let disposed = false;
    function syncLocation() {
      if (disposed) return;
      const url = new URL(window.location.href);
      const path = url.searchParams.get("path");
      const view = url.searchParams.get("view");
      const match = /^#L([1-9]\d*)(?:-L([1-9]\d*))?$/.exec(url.hash);
      const line = match ? Number(match[1]) : null;
      setSelected(path && path.length <= 4096 ? path : "");
      setSelectedLine(line && Number.isSafeInteger(line) ? line : null);
      const end = match?.[2] ? Number(match[2]) : null;
      setSelectedEndLine(
        end && Number.isSafeInteger(end) && line && end >= line ? end : null,
      );
      setMainView(
        view === "architecture" ||
          view === "health" ||
          view === "guide" ||
          view === "docs"
          ? view
          : "overview",
      );
      setActivePane("content");
    }
    queueMicrotask(syncLocation);
    window.addEventListener("popstate", syncLocation);
    return () => {
      disposed = true;
      window.removeEventListener("popstate", syncLocation);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          `/api/repositories/${encodeURIComponent(repoId)}`,
          {
            signal: controller.signal,
            headers: browserOwner
              ? { "X-Lunexa-Owner": browserOwner }
              : undefined,
          },
        );
        const result = listingSchema.safeParse(await response.json());
        if (!response.ok || !result.success) throw new Error();
        setListing(result.data);
      } catch {
        if (!controller.signal.aborted)
          setError("Could not load this repository. It may have been removed.");
      }
    }
    void load();
    return () => controller.abort();
  }, [repoId, browserOwner]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    async function load() {
      setFileLoading(true);
      setFile(null);
      setFileError(false);
      try {
        const response = await fetch(
          `/api/repositories/${encodeURIComponent(repoId)}?path=${encodeURIComponent(selected)}`,
          {
            signal: controller.signal,
            headers: browserOwner
              ? { "X-Lunexa-Owner": browserOwner }
              : undefined,
          },
        );
        const result = fileSchema.safeParse(await response.json());
        if (!response.ok || !result.success) throw new Error();
        setFile(result.data.file);
      } catch {
        if (!controller.signal.aborted) setFileError(true);
      } finally {
        if (!controller.signal.aborted) setFileLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [repoId, selected, fileRetry, browserOwner]);
  function openFile(
    path: string,
    line: number | null = null,
    endLine: number | null = null,
  ) {
    const url = new URL(window.location.href);
    url.searchParams.set("path", path);
    url.searchParams.delete("view");
    url.hash = line
      ? `L${line}${endLine && endLine > line ? `-L${endLine}` : ""}`
      : "";
    window.history.pushState(null, "", url);
    setSelected(path);
    setSelectedLine(line);
    setSelectedEndLine(endLine);
    setActivePane("content");
    setCopyMessage("");
  }
  function showView(
    view: "overview" | "architecture" | "health" | "guide" | "docs",
  ) {
    const url = new URL(window.location.href);
    url.searchParams.delete("path");
    if (view === "overview") url.searchParams.delete("view");
    else url.searchParams.set("view", view);
    url.hash = "";
    window.history.pushState(null, "", url);
    setSelected("");
    setSelectedLine(null);
    setSelectedEndLine(null);
    setMainView(view);
    setActivePane("content");
  }
  async function copyFileLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyMessage("Link copied.");
    } catch {
      setCopyMessage("Could not copy the link. Copy it from the address bar.");
    }
  }
  async function copySource() {
    if (file?.content === undefined) return;
    try {
      await navigator.clipboard.writeText(file.content);
      setCopyMessage("Source copied.");
    } catch {
      setCopyMessage(
        "Could not copy source. Select the text and copy it manually.",
      );
    }
  }
  const explorer = (
    <section
      aria-label="Repository files"
      className="flex h-full min-h-0 flex-col bg-surface"
    >
      <div className="border-b border-border-subtle px-3 py-3">
        <h2 className="section-label">Repository</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        <button
          onClick={() => showView("overview")}
          aria-current={
            !selected && mainView === "overview" ? "true" : undefined
          }
          className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-dense text-fg-secondary hover:bg-surface-raised aria-[current=true]:font-medium aria-[current=true]:bg-accent-subtle aria-[current=true]:text-accent-text"
        >
          <LayoutDashboard className="size-4" />
          Overview
        </button>
        <button
          onClick={() => showView("architecture")}
          aria-current={
            !selected && mainView === "architecture" ? "true" : undefined
          }
          className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-dense text-fg-secondary hover:bg-surface-raised aria-[current=true]:font-medium aria-[current=true]:bg-accent-subtle aria-[current=true]:text-accent-text"
        >
          <GitBranch className="size-4" />
          Architecture
        </button>
        <button
          onClick={() => showView("health")}
          aria-current={!selected && mainView === "health" ? "true" : undefined}
          className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-dense text-fg-secondary hover:bg-surface-raised aria-[current=true]:font-medium aria-[current=true]:bg-accent-subtle aria-[current=true]:text-accent-text"
        >
          <Activity className="size-4" />
          Code health
        </button>
        <button
          onClick={() => showView("guide")}
          aria-current={!selected && mainView === "guide" ? "true" : undefined}
          className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-dense text-fg-secondary hover:bg-surface-raised aria-[current=true]:font-medium aria-[current=true]:bg-accent-subtle aria-[current=true]:text-accent-text"
        >
          <BookOpen className="size-4" />
          Onboarding
        </button>
        <button
          onClick={() => showView("docs")}
          aria-current={!selected && mainView === "docs" ? "true" : undefined}
          className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-dense text-fg-secondary hover:bg-surface-raised aria-[current=true]:font-medium aria-[current=true]:bg-accent-subtle aria-[current=true]:text-accent-text"
        >
          <FileText className="size-4" />
          Documentation
        </button>
        {listing && (
          <FileTree
            files={listing.files}
            selected={selected}
            onOpen={(path) => openFile(path)}
          />
        )}
      </div>
    </section>
  );
  const selectedSize = listing?.files.find(
    (entry) => entry.path === selected,
  )?.size;
  const fileContent = (
    <section aria-label="Source file" className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-12 items-center gap-2 border-b border-border-subtle px-4 py-2">
        <span className="min-w-0 flex-1 font-mono text-xs break-all text-fg-secondary">
          {selected || "No file selected"}
          {selectedLine &&
            ` · line ${selectedLine}${selectedEndLine && selectedEndLine > selectedLine ? `-${selectedEndLine}` : ""}`}
        </span>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Ask about this file"
          disabled={file?.content === undefined}
          onClick={() => {
            setAssistantReference({
              path: selected,
              line: selectedLine ?? undefined,
              id: Date.now(),
            });
            setTool("assistant");
            setFocused(false);
            setActivePane("assistant");
          }}
        >
          <MessageSquare className="size-4" />
          <span className="hidden sm:inline">Ask</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Copy source"
          disabled={file?.content === undefined}
          onClick={() => void copySource()}
        >
          <Copy className="size-4" />
          <span className="hidden sm:inline">Copy</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Copy file link"
          onClick={() => void copyFileLink()}
        >
          <Link2 className="size-4" />
          <span className="hidden sm:inline">Link</span>
        </Button>
      </div>
      {file?.content !== undefined && (
        <p className="border-b border-border-subtle px-4 py-1.5 text-xs text-fg-muted">
          {file.content.split("\n").length.toLocaleString()} lines
          {selectedSize !== undefined &&
            ` · ${selectedSize.toLocaleString()} bytes`}
        </p>
      )}
      {copyMessage && (
        <p role="status" className="px-4 pt-2 text-xs text-fg-secondary">
          {copyMessage}
        </p>
      )}
      {fileLoading ? (
        <p role="status" className="p-6 text-dense text-fg-secondary">
          Loading file…
        </p>
      ) : fileError ? (
        <div className="p-6">
          <p role="alert" className="text-dense text-danger">
            Could not load this file.
          </p>
          <Button
            className="mt-3"
            size="sm"
            onClick={() => setFileRetry((value) => value + 1)}
          >
            Try again
          </Button>
        </div>
      ) : file?.content !== undefined ? (
        <SourceCode
          content={file.content}
          line={selectedLine}
          endLine={selectedEndLine}
          tokens={file.tokens}
        />
      ) : (
        <p className="p-6 text-dense text-fg-secondary">
          {file?.excluded
            ? `This file was not analyzed: ${file.excluded}.`
            : "No readable files are available."}
        </p>
      )}
    </section>
  );
  const content =
    !selected && mainView === "docs" ? (
      <Documentation
        repoId={repoId}
        browserOwner={browserOwner}
        isPrivate={listing?.repository.isPrivate ?? false}
        onOpen={(path, line, endLine) => openFile(path, line, endLine ?? null)}
      />
    ) : !selected && mainView === "guide" ? (
      <OnboardingGuide repoId={repoId} browserOwner={browserOwner} />
    ) : !selected && mainView === "health" ? (
      <CodeHealth
        repoId={repoId}
        browserOwner={browserOwner}
        onOpen={(path, line) => openFile(path, line)}
      />
    ) : !selected && mainView === "architecture" ? (
      <ArchitectureBoundary key={`${browserOwner ?? "legacy"}:${repoId}`}>
        <Architecture
          repoId={repoId}
          browserOwner={browserOwner}
          isPrivate={listing?.repository.isPrivate ?? false}
          onOpen={(path, line, endLine) =>
            openFile(path, line, endLine ?? null)
          }
        />
      </ArchitectureBoundary>
    ) : !selected && listing ? (
      <div className="h-full overflow-auto">
        <RepositoryOverview
          repoId={repoId}
          browserOwner={browserOwner}
          name={listing.repository.fullName}
          branch={listing.repository.branch ?? listing.repository.defaultBranch}
          isPrivate={listing.repository.isPrivate}
          defaultBranch={listing.repository.defaultBranch}
          snapshot={listing.repository}
          facts={listing.facts}
          onOpen={(path, line, endLine) =>
            openFile(path, line ?? null, endLine ?? null)
          }
        />
      </div>
    ) : (
      fileContent
    );
  const openReference = (path: string, line: number, endLine?: number) =>
    openFile(path, line, endLine ?? null);
  const assistant = (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="m-3 flex shrink-0 flex-wrap gap-1 rounded-2xl bg-bg p-1">
        {(["assistant", "search"] as const).map((item) => (
          <Button
            key={item}
            variant="ghost"
            aria-pressed={tool === item}
            className="min-w-0 flex-1 rounded-xl px-2 aria-pressed:bg-surface-raised aria-pressed:text-fg"
            onClick={() => setTool(item)}
          >
            {item === "assistant" ? (
              <MessageSquare className="size-4" />
            ) : (
              <Search className="size-4" />
            )}
            {item === "assistant" ? "Assistant" : "Search"}
          </Button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <div className="h-full" hidden={tool !== "search"}>
          <SourceSearch
            repoId={repoId}
            browserOwner={browserOwner}
            isPrivate={listing?.repository.isPrivate ?? false}
            onOpen={openReference}
          />
        </div>
        <div className="h-full" hidden={tool !== "assistant"}>
          <Assistant
            onSearch={() => setTool("search")}
            key={assistantReference?.id ?? "default"}
            repoId={repoId}
            browserOwner={browserOwner}
            isPrivate={listing?.repository.isPrivate ?? false}
            snapshotAt={listing?.repository.importedAt ?? ""}
            snapshotKey={listing?.repository.snapshotKey}
            onOpen={openReference}
            openFile={
              selected && file?.path === selected && file.content !== undefined
                ? { path: selected, line: selectedLine ?? undefined }
                : undefined
            }
            initialReference={assistantReference}
          />
        </div>
      </div>
    </div>
  );
  return (
    <div className="workbench flex h-[100dvh] flex-col bg-bg text-fg md:p-3">
      <header className="studio-header mb-2 flex min-h-13 shrink-0 items-center gap-2 px-3">
        <Link
          href="/"
          aria-label="Back to workspace"
          className="rounded-md p-1.5 text-fg-secondary hover:bg-surface-raised hover:text-fg"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <span className="min-w-0 truncate text-dense font-medium">
          {listing?.repository.fullName ?? "Repository"}
        </span>
        {listing && (
          <span className="hidden truncate rounded-md bg-surface-raised px-2 py-1 font-mono text-xs text-fg-secondary sm:inline">
            {listing.repository.branch ?? listing.repository.defaultBranch}
            {listing.repository.commitSha &&
              ` · ${listing.repository.commitSha.slice(0, 7)}`}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            className="hidden md:inline-flex"
            aria-pressed={focused}
            aria-label="Focus mode"
            onClick={() => setFocused(!focused)}
          >
            {focused ? (
              <Minimize2 className="size-4" />
            ) : (
              <Maximize2 className="size-4" />
            )}
            {focused ? "Show panels" : "Focus"}
          </Button>
          <HeaderActions repository={listing?.repository.fullName} />
          <GithubLink owner={browserOwner} />
          <SettingsPopup legacy={!browserOwner} />
        </div>
      </header>
      {error ? (
        <main className="p-6 text-dense text-danger" role="alert">
          {error}
        </main>
      ) : !listing ? (
        <RepositoryLoading />
      ) : (
        <>
          <main className="studio-panes min-h-0 flex-1">
            <RepositoryPanes
              repoId={repoId}
              focused={focused}
              explorer={explorer}
              content={content}
              assistant={assistant}
              activePane={activePane}
              onPaneChange={setActivePane}
            />
          </main>
          {listing.repository.partial && (
            <p
              role="status"
              className="border-t border-border-subtle px-4 py-2 text-xs text-warning"
            >
              Partial import: {listing.repository.warnings.join(" ")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
