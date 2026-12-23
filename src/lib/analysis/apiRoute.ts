/** Supported Next route-file conventions shared by facts, documents and graph matching. */
export function apiRouteSegments(path: string): string[] | undefined {
  if (path.length > 4096 || path.startsWith("/") || path.includes("\\") || /[\x00-\x1f\x7f]/.test(path) || path.split("/").some((part) => !part || part === "." || part === "..")) return;
  const match = /(?:^|\/)(?:src\/)?app\/api(?:\/(.+))?\/route\.[cm]?[jt]sx?$/i.exec(path);
  const page = /(?:^|\/)(?:src\/)?pages\/api\/(.+)\.[cm]?[jt]sx?$/i.exec(path);
  const raw = match ? (match[1] ?? "") : page?.[1];
  if (raw === undefined) return;
  const segments = raw ? raw.split("/").filter((part) => !/^\([^/]+\)$/.test(part)) : [];
  if (page && segments.at(-1) === "index") segments.pop();
  if (segments.some((part) => part.startsWith("@") || part.includes("...") || !/^(?:[a-z\d_.-]+|\[[a-z\d_]+\])$/i.test(part))) return;
  return ["api", ...segments];
}
export function isApiRoutePath(path: string): boolean {
  return apiRouteSegments(path) !== undefined;
}
