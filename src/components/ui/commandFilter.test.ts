import { describe, expect, it } from "vitest";
import { filterCommands, scoreCommand } from "./commandFilter";

const groups = [
  {
    id: "repository",
    label: "Repository",
    commands: [
      { id: "import", label: "Import repository", keywords: ["github", "clone"] },
      { id: "reindex", label: "Re-index", keywords: ["refresh"] },
      { id: "remove", label: "Remove repository", keywords: ["delete"] },
    ],
  },
  {
    id: "view",
    label: "View",
    commands: [
      { id: "theme", label: "Toggle theme", keywords: ["dark", "light", "appearance"] },
      { id: "tabs", label: "Open tabs settings", keywords: [] },
      { id: "table", label: "Jump to table", keywords: [] },
    ],
  },
];

const ids = (result: ReturnType<typeof filterCommands>) =>
  result.map((group) => `${group.id}: ${group.commands.map((command) => command.id).join(",")}`);

describe("scoreCommand", () => {
  it("scores a label prefix above a word start, a substring and a subsequence", () => {
    const prefix = scoreCommand({ id: "", label: "tabs" }, "tab");
    const word = scoreCommand({ id: "", label: "open tabs" }, "tab");
    const substring = scoreCommand({ id: "", label: "portable" }, "tab");
    const subsequence = scoreCommand({ id: "", label: "turn a bolt" }, "tab");
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(substring);
    expect(substring).toBeGreaterThan(subsequence);
    expect(subsequence).toBeGreaterThan(0);
  });

  it("prefers the shorter of two prefix matches", () => {
    expect(scoreCommand({ id: "", label: "tabs" }, "ta")).toBeGreaterThan(
      scoreCommand({ id: "", label: "table of contents" }, "ta"),
    );
  });

  it("is case-insensitive and ignores surrounding space", () => {
    expect(scoreCommand({ id: "", label: "Import" }, "  IMPORT ")).toBeGreaterThan(0);
  });

  it("matches a keyword below an equal label match, and nothing below zero", () => {
    const byLabel = scoreCommand({ id: "", label: "theme" }, "theme");
    const byKeyword = scoreCommand({ id: "", label: "Toggle theme", keywords: ["theme"] }, "theme");
    expect(byLabel).toBeGreaterThan(byKeyword);
    expect(byKeyword).toBeGreaterThan(0);
    expect(scoreCommand({ id: "", label: "Nothing here" }, "zzz")).toBe(0);
  });
});

describe("filterCommands", () => {
  it("returns everything in its original order for an empty query", () => {
    expect(ids(filterCommands(groups, ""))).toEqual([
      "repository: import,reindex,remove",
      "view: theme,tabs,table",
    ]);
    expect(ids(filterCommands(groups, "   "))).toHaveLength(2);
  });

  it("keeps matching commands, best first, and drops groups left empty", () => {
    // A word start counts too, so "Import repository" comes last rather than not at all.
    expect(ids(filterCommands(groups, "re"))).toEqual(["repository: reindex,remove,import"]);
    expect(ids(filterCommands(groups, "tab"))).toEqual(["view: tabs,table"]);
  });

  it("matches keywords", () => {
    expect(ids(filterCommands(groups, "github"))).toEqual(["repository: import"]);
    expect(ids(filterCommands(groups, "dark"))).toEqual(["view: theme"]);
  });

  it("matches characters in order", () => {
    expect(ids(filterCommands(groups, "ridx"))).toEqual(["repository: reindex"]);
  });

  it("returns nothing when no command matches", () => {
    expect(filterCommands(groups, "quantum")).toEqual([]);
  });
});
