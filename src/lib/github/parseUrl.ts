import { z } from "zod";

const ownerSchema = z
  .string()
  .min(1)
  .max(39)
  .regex(/^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i)
  .refine((value) => !value.includes("--"));
const repoSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z\d_.-]+$/i)
  .refine((value) => value !== "." && value !== "..");

export interface GitHubRepositoryInput {
  owner: string;
  repo: string;
  treePath?: string;
}

/** Parses repository identifiers without ever accepting a user-supplied host for server requests. */
export function parseGitHubRepository(
  input: string,
): GitHubRepositoryInput | null {
  const text = input.trim();
  let path: string;
  if (/^git@github\.com:/i.test(text)) {
    path = text.slice("git@github.com:".length);
  } else if (/^https:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      if (
        url.hostname.toLowerCase() !== "github.com" ||
        url.port ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        return null;
      path = url.pathname.replace(/^\//, "");
    } catch {
      return null;
    }
  } else if (/^[\w.-]+\/[\w.-]+(?:\.git)?\/?$/i.test(text)) {
    path = text;
  } else return null;
  const parts = path.replace(/\/$/, "").split("/");
  const owner = parts[0];
  const repo = parts[1]?.replace(/\.git$/i, "");
  if (
    !ownerSchema.safeParse(owner).success ||
    !repoSchema.safeParse(repo).success
  )
    return null;
  if (
    parts.length > 2 &&
    (parts[2] !== "tree" ||
      parts.length < 4 ||
      parts.slice(3).some((part) => !part || part === "." || part === ".."))
  )
    return null;
  // A tree URL can contain slashes in its branch name; resolve it against GitHub's refs later.
  let treePath: string | undefined;
  if (parts.length > 2) {
    try {
      treePath = parts
        .slice(3)
        .map((part) => decodeURIComponent(part))
        .join("/");
    } catch {
      return null;
    }
    if (
      !treePath ||
      /[\x00-\x1f\x7f\\]/.test(treePath) ||
      treePath.split("/").some((part) => !part || part === "." || part === "..")
    )
      return null;
  }
  return { owner: owner!, repo: repo!, ...(treePath ? { treePath } : {}) };
}
