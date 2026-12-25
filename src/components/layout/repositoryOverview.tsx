import { Button, syntax } from "@/components/ui";
import { Folder, GitBranch } from "lucide-react";
import { Stack } from "./stack";
import { GeneratedDiagram } from "./generatedDiagram";
import { ArchitectureBoundary } from "./architectureBoundary";

import { BranchSelector } from "./branchSelector";
import { GeneratedOverview } from "./generatedOverview";
import type { RepositoryFacts } from "@/lib/analysis/facts";

export function RepositoryOverview({
  repoId,
  name,
  branch,
  defaultBranch,
  isPrivate,
  facts,
  snapshot,
  onOpen,
  browserOwner,
}: {
  repoId: string;
  name: string;
  branch: string;
  defaultBranch: string;
  isPrivate: boolean;
  facts: RepositoryFacts;
  snapshot: { importedAt: string; snapshotKey?: string };
  onOpen: (path: string, line?: number, endLine?: number) => void;
  browserOwner?: string;
}) {
  const stack = [
    ...(facts.technologies ?? [])
      .filter(
        (name) => !facts.languages.some((language) => language.name === name),
      )
      .map((name) => ({ name })),
    ...facts.languages,
  ];
  return (
    <div className="mx-auto max-w-7xl px-5 py-7 lg:px-6 lg:py-6">
      <header className="pb-2">
        <h1 className="break-all display-title">{name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-secondary">
          <span className="inline-flex items-center gap-1.5 whitespace-normal break-all font-mono">
            <GitBranch aria-hidden className="size-3.5" />
            {branch}
          </span>
          <span>
            {facts.included} of {facts.files} readable files
          </span>
        </div>
        <div className="mt-4">
          <Stack items={stack} />
        </div>
      </header>
      <ArchitectureBoundary key={repoId}>
        <GeneratedDiagram
          autoStart
          allowPublished={!isPrivate && branch === defaultBranch}
          repoId={repoId}
          browserOwner={browserOwner}
          isPrivate={isPrivate}
          snapshot={snapshot}
          onOpen={onOpen}
        />
      </ArchitectureBoundary>
      <section className="py-6">
        {facts.directories.length > 0 && (
          <>
            <h2 className="text-base font-semibold">Folders</h2>
            <ul className="mt-3 grid max-h-52 grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))] gap-2 overflow-auto">
              {facts.directories.map((dir) => (
                <li
                  key={dir}
                  className="flex items-center gap-2 rounded-xl bg-bg p-3 font-mono text-xs break-all"
                >
                  <Folder
                    className="size-4 shrink-0 text-accent-text"
                    aria-hidden
                  />
                  {dir}
                </li>
              ))}
            </ul>
          </>
        )}
        {facts.entryPoints.length > 0 && (
          <div className="mt-4">
            <h3 className="text-dense font-medium">Entry points & config</h3>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              {facts.entryPoints.slice(0, 20).map((path) => (
                <Button
                  variant="link"
                  key={path}
                  onClick={() => onOpen(path)}
                  className="whitespace-normal break-all text-left font-mono text-xs text-accent-text hover:underline"
                >
                  {path}
                </Button>
              ))}
            </div>
          </div>
        )}
        {facts.apiRoutes.length > 0 && (
          <div className="mt-4">
            <h3 className="text-dense font-medium">Next.js API route files</h3>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              {facts.apiRoutes.slice(0, 20).map((path) => (
                <Button
                  variant="link"
                  key={path}
                  onClick={() => onOpen(path)}
                  className="whitespace-normal break-all text-left font-mono text-xs text-accent-text hover:underline"
                >
                  {path}
                </Button>
              ))}
            </div>
            {facts.apiRoutes.length > 20 && (
              <p className="mt-2 text-xs text-fg-muted">
                First 20 routes shown.
              </p>
            )}
          </div>
        )}
      </section>
      <BranchSelector
        repoId={repoId}
        current={branch}
        browserOwner={browserOwner}
        repositoryName={name}
        isPrivate={isPrivate}
      />
      {facts.manifests.length > 0 && (
        <section className="py-5">
          <h2 className="text-base font-semibold">
            Packages ({facts.manifests.length})
          </h2>
          <div className="mt-4 divide-y divide-border-subtle">
            {facts.manifests.map((manifest) => (
              <div key={manifest.path} className="py-4 first:pt-0">
                <Button
                  variant="link"
                  onClick={() => onOpen(manifest.path)}
                  className="whitespace-normal break-all font-mono text-dense text-accent-text hover:underline"
                >
                  {manifest.path}
                </Button>
                <p className="mt-1 text-dense text-fg-secondary">
                  {manifest.name || "Unnamed package"} · {manifest.dependencies}{" "}
                  dependencies
                </p>
                {!!manifest.packages?.length && (
                  <div className="mt-3">
                    <Stack
                      items={manifest.packages.map((name) => ({ name }))}
                    />
                    {manifest.dependencies > manifest.packages.length && (
                      <p className="mt-2 text-xs text-fg-secondary">
                        Open the manifest for all dependencies.
                      </p>
                    )}
                  </div>
                )}
                {manifest.scripts.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {manifest.scripts.slice(0, 12).map((script) => (
                      <div
                        key={script.name}
                        className="grid gap-1 text-xs sm:grid-cols-[8rem_1fr]"
                      >
                        <span className="font-medium text-fg-secondary">
                          {script.name}
                        </span>
                        <code className="min-w-0 overflow-x-auto font-mono text-fg-muted">
                          {syntax(script.command)}
                        </code>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      <GeneratedOverview
        repoId={repoId}
        browserOwner={browserOwner}
        isPrivate={isPrivate}
        onOpen={(path, line, endLine) => onOpen(path, line, endLine)}
      />
    </div>
  );
}
