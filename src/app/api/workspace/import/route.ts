import { browserStorageReady } from "@/lib/storage/browserMode";
import { z } from "zod";
import { branchSchema } from "@/lib/github/branch";
import { GitHubError } from "@/lib/github/client";
import { startWorkspaceImport } from "@/lib/indexing/workspaceJobs";
import { sameOrigin } from "@/lib/security/origin";
import { workspaceId } from "@/lib/storage/workspaceStorage";
import { cookies } from "next/headers";
import { sessionCookie } from "@/lib/auth/session";
import { sessionGitHubCredential } from "@/lib/github/sessionToken";

const inputSchema = z.object({ repository: z.string().trim().min(1).max(2048), branch: branchSchema.optional(), privateAccess: z.boolean().optional() }).strict();
export async function POST(request: Request) {
  if (!browserStorageReady())
    return Response.json({ error: { code: "NOT_READY", message: "Browser storage is not available yet." } }, { status: 503 });
  if (!sameOrigin(request))
    return Response.json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } }, { status: 403 });
  let input: unknown;
  try { input = await request.json(); } catch { input = null; }
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success)
    return Response.json({ error: { code: "INVALID_BODY", message: "Enter a valid repository and branch." } }, { status: 400 });
  try {
    const scope = await workspaceId();
    if (request.headers.get("x-lunexa-owner") !== scope.split(":", 1)[0])
      return Response.json({ error: { code: "ACCOUNT_CHANGED", message: "The account changed. Open the workspace again." } }, { status: 409 });
    let credential: { token: string; signal: AbortSignal; authorize: () => Promise<boolean> } | undefined;
    if (parsed.data.privateAccess) {
      if (process.env.LUNEXA_ACCOUNT_EXPERIMENTAL !== "1" || scope.startsWith("anonymous:"))
        return Response.json({ error: { code: "SIGN_IN_REQUIRED", message: "Sign in and connect your GitHub account first." } }, { status: 401 });
      const session = (await cookies()).get(sessionCookie)?.value;
      const currentCredential = await sessionGitHubCredential(session);
      if (!currentCredential)
        return Response.json({ error: { code: "GITHUB_NOT_CONNECTED", message: "Connect your GitHub account to import a private repository." } }, { status: 401 });
      credential = { token: currentCredential.token, signal: currentCredential.signal, authorize: async () => (await sessionGitHubCredential(session))?.signal === currentCredential.signal };
    }
    return Response.json({ job: startWorkspaceImport(scope, parsed.data.repository, parsed.data.branch, credential) }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof GitHubError)
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    return Response.json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "Could not start the import in this workspace." } }, { status: 503 });
  }
}
