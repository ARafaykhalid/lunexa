import "server-only";
import { z } from "zod";
import { GitHubError } from "./client";
const responseSchema = z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/i) });
/** Resolve a branch to a commit before downloading, so the snapshot is stable. */
export async function resolveCommit(
  owner: string,
  repo: string,
  branch: string,
  options: {
    token?: string;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
  } = {},
): Promise<string> {
  let response: Response;
  try {
    response = await (options.fetcher ?? fetch)(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(branch)}`,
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
      "Could not resolve the branch on GitHub.",
      502,
    );
  }
  if (response.status === 404)
    throw new GitHubError(
      "BRANCH_NOT_FOUND",
      "The selected branch could not be found.",
      404,
    );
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
      "Could not resolve the branch on GitHub.",
      502,
    );
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GitHubError(
      "GITHUB_ERROR",
      "GitHub returned an invalid commit response.",
      502,
    );
  }
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success)
    throw new GitHubError(
      "GITHUB_ERROR",
      "GitHub returned an invalid commit response.",
      502,
    );
  return parsed.data.sha.toLowerCase();
}
