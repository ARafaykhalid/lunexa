/** Legacy GitHub settings use a server-wide credential and must never serve browser workspaces. */
export function legacyGitHubUnavailable(request: Request): Response | null {
  if (process.env.NODE_ENV === "production" || process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1" || request.headers.has("x-lunexa-owner"))
    return Response.json({ error: { code: "NOT_READY", message: "Use account-scoped GitHub access in browser workspaces." } }, { status: 503 });
  return null;
}
