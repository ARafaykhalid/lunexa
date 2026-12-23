import { z } from "zod";
import { checkDependencies } from "@/lib/analysis/dependencies";
import { sameOrigin } from "@/lib/security/origin";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { repositorySchema } from "@/schemas/repository";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage, scope) => {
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
      {
        error: {
          code: "INVALID_BODY",
          message: "Confirm the npm registry check.",
        },
      },
      { status: 400 },
    );
  }
  const input = z
    .object({ confirm: z.literal(true) })
    .strict()
    .safeParse(body);
  if (!input.success)
    return Response.json(
      {
        error: {
          code: "CONFIRMATION_REQUIRED",
          message: "Confirm the npm registry check.",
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
    const repo = repositorySchema.safeParse(raw);
    if (!repo.success) throw new Error();
    return Response.json(
      await checkDependencies(repo.data.files, {
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
        cache: scope === undefined,
      }),
    );
  } catch {
    return Response.json(
      {
        error: {
          code: "REGISTRY_ERROR",
          message: "Could not check dependencies. Try again later.",
        },
      },
      { status: 502 },
    );
  }
  });
}
