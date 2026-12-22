"use client";

import { useMemo, useState } from "react";
import { TechnologyIcon } from "./stack";
import { languageForFile } from "@/lib/analysis/languages";
import { Folder, Search } from "lucide-react";
import { Input, Tree, TreeItem } from "@/components/ui";

export interface FileEntry {
  path: string;
  size: number;
  excluded?: string;
}
interface Directory {
  name: string;
  path: string;
  directories: Map<string, Directory>;
  files: FileEntry[];
}
function directory(name: string, path: string): Directory {
  return { name, path, directories: new Map(), files: [] };
}
export function buildFileTree(files: FileEntry[]): Directory {
  const root = directory("", "");
  for (const file of files) {
    const parts = file.path.split("/");
    let parent = root;
    for (const segment of parts.slice(0, -1)) {
      if (!parent.directories.has(segment))
        parent.directories.set(
          segment,
          directory(
            segment,
            parent.path ? `${parent.path}/${segment}` : segment,
          ),
        );
      parent = parent.directories.get(segment)!;
    }
    parent.files.push(file);
  }
  return root;
}

export function FileTree({
  files,
  selected,
  onOpen,
}: {
  files: FileEntry[];
  selected: string;
  onOpen: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [filteredExpanded, setFilteredExpanded] = useState<
    Record<string, boolean>
  >({});
  const [limits, setLimits] = useState<Record<string, number>>({});
  const matching = useMemo(
    () =>
      files.filter((file) =>
        file.path.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [files, query],
  );
  const tree = useMemo(() => buildFileTree(matching), [matching]);
  const filtering = query.trim().length > 0;
  function isExpanded(path: string) {
    return filtering
      ? (filteredExpanded[path] ??
          (matching.length <= 200 || selected.startsWith(`${path}/`)))
      : (expanded[path] ?? selected.startsWith(`${path}/`));
  }
  function setFolder(path: string, open: boolean) {
    const setter = filtering ? setFilteredExpanded : setExpanded;
    setter((current) => ({ ...current, [path]: open }));
  }
  function choose(value: string) {
    if (value.startsWith("file:")) onOpen(value.slice(5));
    else if (value.startsWith("dir:")) {
      const path = value.slice(4);
      setFolder(path, !isExpanded(path));
    } else if (value.startsWith("more:")) {
      const path = value.slice(5);
      setLimits((current) => ({
        ...current,
        [path]: (current[path] ?? 200) + 200,
      }));
    }
  }
  function level(node: Directory): React.ReactNode {
    const dirs = [...node.directories.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const entries = [...node.files].sort((a, b) =>
      a.path.localeCompare(b.path),
    );
    const children = [
      ...dirs.map((item) => ({ kind: "dir" as const, item })),
      ...entries.map((item) => ({ kind: "file" as const, item })),
    ];
    const limit = limits[node.path] ?? 200;
    return (
      <>
        {children.slice(0, limit).map((child) =>
          child.kind === "dir" ? (
            <TreeItem
              key={`dir:${child.item.path}`}
              value={`dir:${child.item.path}`}
              label={child.item.name}
              aria-label={child.item.name}
              icon={<Folder aria-hidden="true" />}
              expanded={isExpanded(child.item.path)}
              onExpandedChange={(open) => setFolder(child.item.path, open)}
              onClick={(event) => event.stopPropagation()}
            >
              <TreeLevel node={child.item} render={level} />
            </TreeItem>
          ) : (
            <TreeItem
              key={`file:${child.item.path}`}
              value={`file:${child.item.path}`}
              label={child.item.path.split("/").at(-1)}
              aria-label={`${child.item.path.split("/").at(-1)}${child.item.excluded ? ", excluded from analysis" : ""}`}
              icon={
                <TechnologyIcon small name={languageForFile(child.item.path)} />
              }
              trailing={
                child.item.excluded ? (
                  <span className="text-2xs">Excluded</span>
                ) : undefined
              }
              onClick={(event) => event.stopPropagation()}
            />
          ),
        )}
        {children.length > limit && (
          <TreeItem
            value={`more:${node.path}`}
            label={`Show more (${children.length - limit} remaining)`}
            onClick={(event) => event.stopPropagation()}
          />
        )}
      </>
    );
  }
  return (
    <div className="mt-3 border-t border-border-subtle pt-3">
      <h3 className="px-2 text-xs font-medium text-fg-muted">FILES</h3>
      <div className="relative my-2">
        <Search
          aria-hidden="true"
          className="absolute top-2 left-2 size-4 text-fg-muted"
        />
        <Input
          className="pl-8"
          aria-label="Filter files"
          placeholder="Filter files…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setFilteredExpanded({});
            setLimits({});
          }}
        />
      </div>
      {filtering && matching.length > 200 && (
        <p className="px-2 py-1 text-xs text-fg-muted">
          Many matches; expand folders to browse.
        </p>
      )}
      {matching.length ? (
        <Tree
          aria-label="Repository file tree"
          value={selected ? `file:${selected}` : ""}
          onValueChange={choose}
        >
          {level(tree)}
        </Tree>
      ) : (
        <p className="px-2 py-3 text-dense text-fg-muted">No matching files.</p>
      )}
    </div>
  );
}
function TreeLevel({
  node,
  render,
}: {
  node: Directory;
  render: (node: Directory) => React.ReactNode;
}) {
  return <>{render(node)}</>;
}
