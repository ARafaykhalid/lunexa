import { z } from "zod";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { searchRepository } from "@/lib/retrieval/repositorySearch";
import { repositorySchema } from "@/schemas/repository";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  const parameters = new URL(request.url).searchParams;
  const query = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .safeParse(parameters.get("q"));
  const path = z.string().trim().max(200).safeParse(parameters.get("path") ?? "");
  if (!/^\d{1,20}$/.test(id) || !query.success || !path.success)
    return Response.json(
      {
        error: {
          code: "INVALID_QUERY",
          message: "Enter a search query of up to 200 characters.",
        },
      },
      { status: 400 },
    );
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const parsed = repositorySchema.safeParse(raw);
    if (!parsed.success) throw new Error("Invalid repository record");
    const files = parsed.data.files.flatMap((file) =>
      file.content === undefined ||
      !file.path.toLowerCase().includes(path.data.toLowerCase())
        ? []
        : [{ path: file.path, content: file.content }],
    );
    return Response.json({
      results: searchRepository(files, query.data),
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "SEARCH_ERROR",
          message: "Could not search this repository.",
        },
      },
      { status: 500 },
    );
  }
  });
}
