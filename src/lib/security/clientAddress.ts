import "server-only";
import { isIP } from "node:net";

/** In trusted-proxy mode the ingress must sanitize this header and block direct access. */
export function clientRateLimitAddress(request: Request): string {
  if (process.env.LUNEXA_TRUST_PROXY !== "1") return "shared";
  const value = request.headers.get("x-forwarded-for");
  if (!value || value.length > 1024) return "shared";
  const address = value.split(",").at(-1)?.trim();
  return address && isIP(address) ? address : "shared";
}
