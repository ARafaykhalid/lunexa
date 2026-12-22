import { fetchGitHubBranches } from "@/lib/github/branches";
import { getGitHubToken } from "@/lib/github/token";
import { parseGitHubRepository } from "@/lib/github/parseUrl";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { repositorySchema } from "@/schemas/repository";
import { cookies } from "next/headers";
import { sessionCookie } from "@/lib/auth/session";
import { sessionGitHubCredential } from "@/lib/github/sessionToken";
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
    const repo = repositorySchema.safeParse(raw);
    if (!repo.success) throw new Error();
    const parsed = parseGitHubRepository(repo.data.fullName);
    if (!parsed) throw new Error();
    const experimental = process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1";
    let token: string | undefined;
    let signal = request.signal;
    let authorize: (() => Promise<boolean>) | undefined;
    if (experimental && repo.data.isPrivate) {
      if (new URL(request.url).searchParams.get("privateAccess") !== "1")
        return Response.json({ error: { code: "PRIVATE_ACCESS_REQUIRED", message: "Confirm private GitHub access to load branches." } }, { status: 403 });
      if (process.env.LUNEXA_ACCOUNT_EXPERIMENTAL !== "1")
        return Response.json({ error: { code: "NOT_READY", message: "Private GitHub access is not available yet." } }, { status: 503 });
      const session = (await cookies()).get(sessionCookie)?.value;
      const credential = await sessionGitHubCredential(session);
      if (!credential)
        return Response.json({ error: { code: "GITHUB_NOT_CONNECTED", message: "Connect your GitHub account to load private branches." } }, { status: 401 });
      token = credential.token;
      authorize = async () => (await sessionGitHubCredential(session))?.signal === credential.signal;
      signal = AbortSignal.any([request.signal, credential.signal]);
      signal.throwIfAborted();
    } else if (!experimental) token = await getGitHubToken();
    const result = await fetchGitHubBranches(parsed.owner, parsed.repo, {
      token,
      signal,
    });
    signal.throwIfAborted();
    if (authorize && !(await authorize()))
      return Response.json({ error: { code: "AUTH_EXPIRED", message: "GitHub access expired. Reconnect and try again." } }, { status: 401 });
    signal.throwIfAborted();
    return Response.json(result);
  } catch {
    return Response.json(
      {
        error: {
          code: "GITHUB_ERROR",
          message: "Could not load branches from GitHub.",
        },
      },
      { status: 502 },
    );
  }
  });
}
