import { z } from "zod";
import { branchSchema } from "@/lib/github/branch";
import { GitHubError } from "@/lib/github/client";
import { startImport } from "@/lib/indexing/jobs";
import { storage } from "@/lib/storage";
import { sameOrigin } from "@/lib/security/origin";
import { repositorySchema } from "@/schemas/repository";
const inputSchema = z.object({ branch: branchSchema }).strict();
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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
  const { id } = await params;
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "INVALID_BODY", message: "Choose a branch." } },
      { status: 400 },
    );
  }
  const input = inputSchema.safeParse(body);
  if (!input.success)
    return Response.json(
      { error: { code: "INVALID_BRANCH", message: "Choose a valid branch." } },
      { status: 400 },
    );
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(raw);
    if (!repo.success) throw new Error();
    return Response.json(
      { job: startImport(repo.data.fullName, input.data.branch) },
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
