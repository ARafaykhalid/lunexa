import { expect, it } from "vitest";
import config from "../next.config";

it("applies baseline security headers to all paths without asserting transport security", async () => {
  const rules = await config.headers!();
  const rule = rules.find((entry) => entry.source === "/:path*");
  expect(rule).toBeDefined();
  const headers = Object.fromEntries(rule!.headers.map(({ key, value }) => [key.toLowerCase(), value]));
  expect(headers).toMatchObject({
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  });
  expect(headers).not.toHaveProperty("strict-transport-security");
});
