export function workspaceCapacityError(error: unknown): Response | null {
  if (!(error instanceof Error) || error.message !== "WORKSPACE_CAPACITY") return null;
  return Response.json({ error: { code: "WORKSPACE_CAPACITY", message: "The temporary workspace is full. Close or remove repositories and try again." } }, { status: 507 });
}
