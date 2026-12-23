import { createOnboardingGuide } from "@/lib/analysis/guide";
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
    return Response.json({
      markdown: createOnboardingGuide(
        parsed.data.fullName,
        parsed.data.branch ?? parsed.data.defaultBranch,
        parsed.data.files,
      ),
    });
  } catch {
    return Response.json(
      {
        error: { code: "GUIDE_ERROR", message: "Could not create the guide." },
      },
      { status: 500 },
    );
  }
  });
}
