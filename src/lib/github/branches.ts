import "server-only";
import { z } from "zod";
import { GitHubError } from "./client";

export function resolveTreeReference(
  treePath: string,
  branches: string[],
  partial = false,
): { branch: string; path: string } | null {
  const branch = branches
    .filter((name) => treePath === name || treePath.startsWith(`${name}/`))
    .sort((a, b) => b.length - a.length)[0];
  return branch && (!partial || branch === treePath)
    ? { branch, path: treePath.slice(branch.length).replace(/^\//, "") }
    : null;
}
export async function fetchGitHubBranches(
  owner: string,
  repo: string,
  options: {
    token?: string;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
    maxPages?: number;
  } = {},
) {
  const branches: string[] = [];
  const maxPages = options.maxPages ?? 1;
  let partial = false;
  for (let page = 1; page <= maxPages; page++) {
    let response: Response;
    try {
      response = await (options.fetcher ?? fetch)(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100&page=${page}`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            ...(options.token
              ? { Authorization: `Bearer ${options.token}` }
              : {}),
          },
          redirect: "manual",
          cache: "no-store",
          signal: options.signal
            ? AbortSignal.any([options.signal, AbortSignal.timeout(30_000)])
            : AbortSignal.timeout(30_000),
        },
      );
    } catch {
      throw new GitHubError(
        "NETWORK",
        "Could not load branches from GitHub.",
        502,
      );
    }
    if (
      response.status === 429 ||
      (response.status === 403 &&
        response.headers.get("x-ratelimit-remaining") === "0")
    )
      throw new GitHubError(
        "RATE_LIMITED",
        "GitHub's request limit has been reached. Try again later.",
        429,
      );
    if (!response.ok)
      throw new GitHubError(
        "GITHUB_ERROR",
        "Could not load branches from GitHub.",
        502,
      );
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new GitHubError(
        "GITHUB_ERROR",
        "GitHub returned an invalid branch list.",
        502,
      );
    }
    const parsed = z
      .array(z.object({ name: z.string().min(1).max(255) }))
      .max(100)
      .safeParse(data);
    if (!parsed.success)
      throw new GitHubError(
        "GITHUB_ERROR",
        "GitHub returned an invalid branch list.",
        502,
      );
    branches.push(...parsed.data.map((branch) => branch.name));
    partial = (response.headers.get("link") ?? "").includes('rel="next"');
    if (!partial) break;
  }
  return { branches, partial };
}
