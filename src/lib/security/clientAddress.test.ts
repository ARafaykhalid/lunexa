import { afterEach, expect, it, vi } from "vitest";
import { clientRateLimitAddress } from "./clientAddress";
const request = (forwarded?: string) => new Request("http://localhost/", { headers: forwarded ? { "X-Forwarded-For": forwarded } : {} });
afterEach(() => vi.unstubAllEnvs());
it("never trusts caller-supplied addresses without explicit proxy configuration", () => {
  vi.stubEnv("LUNEXA_TRUST_PROXY", "");
  expect(clientRateLimitAddress(request("203.0.113.1"))).toBe("shared");
  expect(clientRateLimitAddress(request("203.0.113.2"))).toBe("shared");
});
it("uses only a valid rightmost address from the configured ingress", () => {
  vi.stubEnv("LUNEXA_TRUST_PROXY", "1");
  expect(clientRateLimitAddress(request("198.51.100.1, 203.0.113.8"))).toBe("203.0.113.8");
  expect(clientRateLimitAddress(request("2001:db8::1"))).toBe("2001:db8::1");
  expect(clientRateLimitAddress(request("bad-address"))).toBe("shared");
  expect(clientRateLimitAddress(request())).toBe("shared");
});
