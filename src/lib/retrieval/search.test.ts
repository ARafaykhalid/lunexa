import { describe, expect, it } from "vitest";
import { searchFiles, tokenize } from "./search";

describe("source search", () => {
  it("splits identifiers and is case insensitive", () =>
    expect(tokenize("getUser_name42 HTTPServer")).toEqual([
      "get",
      "user",
      "name42",
      "http",
      "server",
    ]));
  it("returns a real matching line and ranks matching documents", () => {
    const results = searchFiles(
      [
        {
          path: "src/auth.ts",
          content: "export function login() {}\nverifySession(token)",
        },
        { path: "src/index.ts", content: "const count = 2" },
      ],
      "verify session",
    );
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      path: "src/auth.ts",
      line: 2,
      matchedTerms: ["verify", "session"],
    });
  });
  it("matches path-only queries and handles empty input", () => {
    expect(
      searchFiles(
        [{ path: "src/config.ts", content: "const x = 1" }],
        "config",
      )[0]?.path,
    ).toBe("src/config.ts");
    expect(searchFiles([], "config")).toEqual([]);
    expect(searchFiles([{ path: "x", content: "x" }], "...")).toEqual([]);
  });
});
