import { z } from "zod";
import { getGitHubToken } from "@/lib/github/token";
import { getGitHubMetadata, GitHubError } from "@/lib/github/client";
import { legacyGitHubUnavailable } from "@/lib/github/legacyMode";

const bodySchema = z
  .object({ repository: z.string().trim().min(1).max(2048) })
  .strict();

export async function POST(request: Request) {
  const unavailable = legacyGitHubUnavailable(request);
  if (unavailable) return unavailable;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message: "Enter a repository to look up.",
        },
      },
      { status: 400 },
    );
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success)
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message: "Enter a repository to look up.",
        },
      },
      { status: 400 },
    );
  try {
    const repository = await getGitHubMetadata(parsed.data.repository, {
      token: await getGitHubToken(),
      signal: request.signal,
    });
    return Response.json({ repository });
  } catch (error) {
    if (error instanceof GitHubError)
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    return Response.json(
      {
        error: {
          code: "GITHUB_ERROR",
          message: "Could not look up this repository.",
        },
      },
      { status: 502 },
    );
  }
}
