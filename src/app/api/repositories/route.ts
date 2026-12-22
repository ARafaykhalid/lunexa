import { z } from "zod";
import { GitHubError } from "@/lib/github/client";
import { parseGitHubRepository } from "@/lib/github/parseUrl";
import { startImport } from "@/lib/indexing/jobs";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { sameOrigin } from "@/lib/security/origin";
import { repositorySchema, type Repository } from "@/schemas/repository";

const bodySchema = z
  .object({ repository: z.string().trim().min(1).max(2048) })
  .strict();
function summary(repository: Repository) {
  const { files, ...rest } = repository;
  return {
    ...rest,
    fileCount: files.length,
    readableCount: files.filter((file) => file.content !== undefined).length,
  };
}
export async function GET(request: Request) {
  return withRepositoryRead(request, async (storage) => {
  try {
    const ids = await storage.list("repos");
    const values = await Promise.all(
      ids.map((id) => storage.get<unknown>("repos", id)),
    );
    const repositories = values
      .map((value) => repositorySchema.safeParse(value))
      .filter((result) => result.success)
      .map((result) => summary(result.data));
    return Response.json({
      repositories,
      persistenceAvailable: storage.persistenceAvailable,
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load saved repositories.",
        },
      },
      { status: 500 },
    );
  }
  });
}
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" || process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1" || request.headers.has("x-lunexa-owner"))
    return Response.json({ error: { code: "NOT_READY", message: "Use browser workspace import." } }, { status: 503 });
  if (!sameOrigin(request))
    return Response.json(
      {
        error: {
          code: "INVALID_ORIGIN",
          message: "Request origin is not allowed.",
        },
      },
      { status: 403 },
    );
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message: "Enter a repository to import.",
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
          message: "Enter a repository to import.",
        },
      },
      { status: 400 },
    );
  const input = parseGitHubRepository(parsed.data.repository);
  if (!input)
    return Response.json(
      {
        error: {
          code: "INVALID_URL",
          message: "Enter a valid GitHub repository URL or owner/repository.",
        },
      },
      { status: 422 },
    );
  try {
    return Response.json(
      { job: startImport(parsed.data.repository) },
      { status: 202 },
    );
  } catch (error) {
    if (error instanceof GitHubError)
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    return Response.json(
      {
        error: { code: "IMPORT_ERROR", message: "Could not start the import." },
      },
      { status: 500 },
    );
  }
}
