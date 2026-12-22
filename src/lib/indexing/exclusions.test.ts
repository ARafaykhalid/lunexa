import { describe, expect, it } from "vitest";
import { decodeText, exclusionReason, sanitizeEnvironmentExample } from "./exclusions";

describe("index exclusions", () => {
  it.each([
    ".env",
    "config/.env.local",
    "config/.npmrc",
    "id_rsa.pub",
    "foo/private.pem",
    "src/node_modules/x.js",
    ".git/config",
    "src/app.min.js",
    "src/client.generated.ts",
    "src/app.js.map",
    ".ssh/config",
    "id_ecdsa",
    "logo.png",
    "../secrets",
    "a/../../b",
    "src\\secret",
  ])("excludes %s", (path) => {
    expect(exclusionReason(path, 10)).not.toBeNull();
  });
  it("permits example configuration and normal source", () => {
    expect(exclusionReason(".env.example", 10)).toBeNull();
    expect(exclusionReason("src/index.ts", 10)).toBeNull();
  });
  it("rejects oversized files and binary data", () => {
    expect(exclusionReason("src/big.ts", 512 * 1024 + 1)).toBe(
      "file too large",
    );
    expect(decodeText(new Uint8Array([65, 0, 66]))).toBeNull();
    expect(decodeText(new Uint8Array([0xff]))).toBeNull();
    expect(decodeText(new TextEncoder().encode("hello"))).toBe("hello");
  });
  it("redacts multiline environment values while preserving line numbers", () => {
    const value = '# comment\nSECRET="start\nCANARY=not_a_variable\nend"\nexport OK=value\n';
    expect(sanitizeEnvironmentExample(".env.example", value)).toBe("\nSECRET=\n\n\nOK=\n");
  });
});
