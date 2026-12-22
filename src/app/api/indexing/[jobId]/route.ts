import { z } from "zod";
import { sameOrigin } from "@/lib/security/origin";
import { cancelJob, getJob } from "@/lib/indexing/jobs";
const jobIdSchema = z.uuid();
export async function GET(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  if (process.env.NODE_ENV === "production" || process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1" || request.headers.has("x-lunexa-owner"))
    return Response.json({ error: { code: "NOT_READY", message: "Use browser workspace import." } }, { status: 503 });
  const { jobId } = await params;
  const job = jobIdSchema.safeParse(jobId).success ? getJob(jobId) : undefined;
  return job
    ? Response.json({ job })
    : Response.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Import job not found. The server may have restarted.",
          },
        },
        { status: 404 },
      );
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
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
  const { jobId } = await params;
  const status = jobIdSchema.safeParse(jobId).success
    ? cancelJob(jobId)
    : "not_found";
  if (status === "not_found")
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Import job not found." } },
      { status: 404 },
    );
  if (status === "saving")
    return Response.json(
      {
        error: {
          code: "SAVING",
          message: "The import is being saved and can no longer be cancelled.",
        },
      },
      { status: 409 },
    );
  return new Response(null, { status: 204 });
}
