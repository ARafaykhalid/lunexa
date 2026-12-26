import { afterEach, expect, it, vi } from "vitest";
import { browserMode } from "./browserMode";
afterEach(() => vi.unstubAllEnvs());
it("keeps legacy mode by default and fails closed for incomplete browser settings", () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  expect(browserMode()).toBe("legacy");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "");
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "");
  expect(browserMode()).toBe("unavailable");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1");
  expect(browserMode()).toBe("unavailable");
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  expect(browserMode()).toBe("browser");
});
it("fails closed in production for every incomplete flag combination", () => {
  vi.stubEnv("NODE_ENV", "production");
  for (const browser of ["", "1"]) for (const single of ["", "1"]) for (const account of ["", "1"]) {
    vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", browser);
    vi.stubEnv("LUNEXA_SINGLE_INSTANCE", single);
    vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", account);
    expect(browserMode()).toBe(browser && single && account ? "browser" : "unavailable");
  }
});
it("keeps the legacy default for development", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  expect(browserMode()).toBe("legacy");
});
