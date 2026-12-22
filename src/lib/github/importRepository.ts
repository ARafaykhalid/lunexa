import "server-only";
import { getGitHubMetadata, GitHubError } from "./client";
import { parseGitHubRepository } from "./parseUrl";
import { branchSchema } from "./branch";
import { resolveCommit } from "./commit";
import { fetchGitHubBranches, resolveTreeReference } from "./branches";
import { readRepositoryArchive } from "@/lib/indexing/archive";
import type { Repository } from "@/schemas/repository";

export async function importRepository(
  input: string,
  options: {
    token?: string;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
    branch?: string;
    onProgress?: (
      stage: "metadata" | "archive",
      progress?: { bytes: number; files: number; totalBytes?: number },
    ) => void;
  } = {},
): Promise<Repository> {
  const parsed = parseGitHubRepository(input);
  if (!parsed)
    throw new GitHubError(
      "INVALID_URL",
      "Enter a valid GitHub repository URL or owner/repository.",
      422,
    );
  options.onProgress?.("metadata");
  const metadata = await getGitHubMetadata(input, options);
  let branch = options.branch ?? metadata.default_branch;
  if (parsed.treePath && !options.branch) {
    const available = await fetchGitHubBranches(parsed.owner, parsed.repo, {
      token: options.token,
      signal: options.signal,
      fetcher: options.fetcher,
      maxPages: 10,
    });
    const resolved = resolveTreeReference(
      parsed.treePath,
      available.branches,
      available.partial,
    );
    if (!resolved)
      throw new GitHubError(
        "UNKNOWN_BRANCH",
        available.partial
          ? "Could not resolve this branch within the first 1,000 branches. Import the repository URL and choose a branch instead."
          : "Could not find the branch in this GitHub URL.",
        422,
      );
    branch = resolved.branch;
  }
  if (!branchSchema.safeParse(branch).success)
    throw new GitHubError("INVALID_BRANCH", "Enter a valid branch name.", 422);
  const commitSha = await resolveCommit(parsed.owner, parsed.repo, branch, {
    token: options.token,
    signal: options.signal,
    fetcher: options.fetcher,
  });
  const address = `https://codeload.github.com/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/tar.gz/${commitSha}`;
  options.onProgress?.("archive");
  let response: Response;
  try {
    response = await (options.fetcher ?? fetch)(address, {
      headers: options.token
        ? { Authorization: `Bearer ${options.token}` }
        : {},
      redirect: "manual",
      cache: "no-store",
      signal: options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(120_000)])
        : AbortSignal.timeout(120_000),
    });
  } catch {
    throw new GitHubError(
      "NETWORK",
      "Could not download the repository from GitHub.",
      502,
    );
  }
  if (!response.ok || !response.body)
    throw new GitHubError(
      "ARCHIVE_ERROR",
      "GitHub could not provide the repository archive.",
      502,
    );
  const length = Number(response.headers.get("content-length"));
  if (length > 50 * 1024 * 1024)
    throw new GitHubError(
      "TOO_LARGE",
      "The repository archive exceeds the 50 MB download limit.",
      422,
    );
  let archive;
  try {
    archive = await readRepositoryArchive(
      response.body,
      options.signal,
      (progress) =>
        options.onProgress?.("archive", {
          ...progress,
          ...(length > 0 ? { totalBytes: length } : {}),
        }),
    );
  } catch {
    throw new GitHubError(
      "ARCHIVE_ERROR",
      "The repository archive could not be processed or exceeded its size limit.",
      422,
    );
  }
  return {
    id: String(metadata.id),
    fullName: metadata.full_name,
    description: metadata.description,
    defaultBranch: metadata.default_branch,
    branch,
    commitSha,
    // Increment the policy revision whenever exclusions or retained-content rules change.
    snapshotKey: `${commitSha}:index-v3:${metadata.private ? "private" : "public"}`,
    isPrivate: metadata.private,
    language: metadata.language,
    importedAt: new Date().toISOString(),
    ...archive,
  };
}
