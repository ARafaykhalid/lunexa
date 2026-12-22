import "server-only";
import { z } from "zod";
import { parseGitHubRepository } from "./parseUrl";

const metadataSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  full_name: z.string(),
  description: z.string().nullable(),
  default_branch: z.string(),
  private: z.boolean(),
  html_url: z.string().url(),
  language: z.string().nullable(),
});
export type GitHubMetadata = z.infer<typeof metadataSchema>;
export class GitHubError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Requests only GitHub's API. Credentials and redirects are never passed to user-supplied hosts. */
export async function getGitHubMetadata(
  input: string,
  options: {
    token?: string;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
  } = {},
): Promise<GitHubMetadata> {
  const repository = parseGitHubRepository(input);
  if (!repository)
    throw new GitHubError(
      "INVALID_URL",
      "Enter a valid GitHub repository URL or owner/repository.",
      422,
    );
  let response: Response;
  try {
    response = await (options.fetcher ?? fetch)(
      `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}`,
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
      "Could not reach GitHub. Check your connection and try again.",
      502,
    );
  }
  if (response.status === 404)
    throw new GitHubError(
      "NOT_FOUND",
      "Repository not found or you do not have access.",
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
  if (response.status === 401 || response.status === 403)
    throw new GitHubError(
      "PRIVATE_NO_ACCESS",
      "GitHub denied access to this repository.",
      403,
    );
  if (!response.ok)
    throw new GitHubError(
      "GITHUB_ERROR",
      "GitHub could not return this repository. Try again later.",
      502,
    );
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GitHubError(
      "GITHUB_ERROR",
      "GitHub returned an invalid response.",
      502,
    );
  }
  const parsed = metadataSchema.safeParse(body);
  if (!parsed.success)
    throw new GitHubError(
      "GITHUB_ERROR",
      "GitHub returned an invalid response.",
      502,
    );
  return parsed.data;
}
