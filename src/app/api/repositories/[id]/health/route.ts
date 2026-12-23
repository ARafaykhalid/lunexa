import { analyzeHealth } from "@/lib/analysis/health";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { repositorySchema } from "@/schemas/repository";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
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
    if (!parsed.success) throw new Error();
    return Response.json({ report: analyzeHealth(parsed.data.files) });
  } catch {
    return Response.json(
      {
        error: {
          code: "HEALTH_ERROR",
          message: "Could not analyze this repository.",
        },
      },
      { status: 500 },
    );
  }
  });
}
