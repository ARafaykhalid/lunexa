/** Reject browser requests from other origins; requests without an Origin remain usable by local clients. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
