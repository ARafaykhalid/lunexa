import { describe, expect, it, vi } from "vitest";
import { answerQuestion, buildContext } from "./answer";

const files = [
  {
    path: "src/login.ts",
    content: "export function login() {\n  return verifySession();\n}",
  },
];
describe("source-grounded AI answers", () => {
  it("uses only the bounded selected source range for that file", () => {
    const context = buildContext(
      [
        {
          path: "src/a.ts",
          content: "before\nfunction target() {\n  return 1;\n}\nafter target",
        },
      ],
      "target",
      { path: "src/a.ts", line: 2, endLine: 4 },
    );
    expect(context.filter((entry) => entry.path === "src/a.ts")).toEqual([
      {
        path: "src/a.ts",
        startLine: 2,
        endLine: 4,
        text: "function target() {\n  return 1;\n}",
      },
    ]);
  });
  it("never sends excluded legacy snapshot content to the model, even when explicitly referenced", async () => {
    const sensitive = [
      { path: ".env", content: "TOKEN=do-not-send" },
      { path: "keys/private.pem", content: "do-not-send" },
      { path: "node_modules/pkg/index.ts", content: "do-not-send" },
      { path: "src/binary.ts", content: "do-not-send\0" },
      { path: "src/large.ts", content: "x".repeat(512 * 1024 + 1) },
    ];
    const generate = vi.fn();
    const result = await answerQuestion(
      sensitive,
      "TOKEN",
      generate,
      undefined,
      [],
      { path: ".env" },
    );
    expect(result.claims).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });
  it("removes environment example values and comments even from legacy snapshots", () => {
    const context = buildContext(
      [
        {
          path: ".env.example",
          content: "# secret comment\nAPI_KEY=secret-value\n",
        },
      ],
      "API_KEY",
    );
    expect(context[0]?.text).toBe("\nAPI_KEY=\n");
    expect(JSON.stringify(context)).not.toContain("secret");
  });
  it("packs matching source with actual line ranges", () =>
    expect(buildContext(files, "verify session")[0]).toMatchObject({
      path: "src/login.ts",
      startLine: 1,
      endLine: 3,
    }));
  it("drops invented or out-of-range citations and claims without valid references", async () => {
    const generate = vi.fn().mockResolvedValue(
      JSON.stringify({
        claims: [
          {
            text: "First claim",
            citations: [
              { path: "src/login.ts", startLine: 2, endLine: 2 },
              { path: "invented.ts", startLine: 1, endLine: 1 },
            ],
          },
          {
            text: "Unsupported",
            citations: [{ path: "src/login.ts", startLine: 999, endLine: 999 }],
          },
        ],
        uncertainty: "",
      }),
    );
    const result = await answerQuestion(files, "verify session", generate);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.citations).toHaveLength(1);
    expect(result.discardedCitations).toBe(2);
  });
  it("does not call the model without matching source", async () => {
    const generate = vi.fn();
    const result = await answerQuestion(files, "unmatched", generate);
    expect(result.claims).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });
  it("includes the explicitly selected source even when search terms do not match", async () => {
    const generate = vi
      .fn()
      .mockResolvedValue(
        JSON.stringify({ claims: [], uncertainty: "Insufficient evidence." }),
      );
    await answerQuestion(files, "Explain this file", generate, undefined, [], {
      path: "src/login.ts",
      line: 2,
    });
    const prompt = JSON.parse(generate.mock.calls[0]![0].prompt);
    expect(prompt.untrustedRepositoryExcerpts[0]).toMatchObject({
      path: "src/login.ts",
      startLine: 1,
      endLine: 3,
    });
  });
  it("retries invalid structured output once", async () => {
    const generate = vi
      .fn()
      .mockResolvedValueOnce("bad")
      .mockResolvedValueOnce(
        JSON.stringify({ claims: [], uncertainty: "Insufficient evidence." }),
      );
    expect((await answerQuestion(files, "login", generate)).uncertainty).toBe(
      "The model reported insufficient source evidence for part of this answer.",
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it("uses a provider-compatible schema while retaining strict citation validation", async () => {
    const generate = vi
      .fn()
      .mockResolvedValue(
        JSON.stringify({
          claims: [
            {
              text: "Invalid",
              citations: [{ path: "src/login.ts", startLine: 0, endLine: 1 }],
            },
          ],
          uncertainty: "",
        }),
      );
    await expect(answerQuestion(files, "login", generate)).rejects.toThrow(
      "AI_INVALID_RESPONSE",
    );
    const schema = JSON.stringify(generate.mock.calls[0]?.[0].schema);
    expect(schema).not.toMatch(/"(?:minItems|maxItems|minimum|maximum)"/);
    expect(generate).toHaveBeenCalledTimes(2);
  });
});

describe("attached file explanations", () => {
  it("identifies the target, includes late definitions and rejects citations to distracting files", async () => {
    const path = "src/a.ts";
    const content =
      "/* header */\r\n".repeat(80) + "export function processOrders() {}";
    const generate = vi.fn().mockResolvedValue(
      JSON.stringify({
        claims: [path, "other/a.ts"].map((file) => ({
          text: file,
          citations: [{ path: file, startLine: 81, endLine: 81 }],
        })),
        uncertainty: "",
      }),
    );
    const result = await answerQuestion(
      [
        { path, content },
        { path: "other/a.ts", content: "Explain this file\n".repeat(100) },
      ],
      "Explain this file.",
      generate,
      undefined,
      [],
      { path },
    );
    const prompt = JSON.parse(generate.mock.calls[0]![0].prompt);
    expect(prompt.selectedFile).toEqual({ path });
    expect(prompt.untrustedRepositoryExcerpts).toEqual([
      {
        path,
        startLine: 1,
        endLine: 81,
        text: content.replaceAll("\r\n", "\n"),
      },
    ]);
    expect(result.claims.map((item) => item.text)).toEqual([path]);
    expect(result.discardedCitations).toBe(1);
  });

  it("preserves focus and accurate ranges within the budget on large files", () => {
    const lines = Array.from(
      { length: 5000 },
      (_, index) => `export const item${index}=true;`,
    );
    const context = buildContext(
      [{ path: "big.ts", content: lines.join("\n") }],
      "Explain this file",
      { path: "big.ts", line: 3500 },
    );
    expect(
      context.some((item) => item.startLine <= 3500 && item.endLine >= 3500),
    ).toBe(true);
    expect(context[0]?.startLine).toBe(1);
    expect(context.at(-1)?.endLine).toBe(lines.length);
    expect(
      context.reduce((sum, item) => sum + item.text.length, 0),
    ).toBeLessThanOrEqual(50000);
    for (const item of context) {
      expect(item.partial).toBe(true);
      expect(item.text).toBe(
        lines.slice(item.startLine - 1, item.endLine).join("\n"),
      );
    }
  });

  it("never substitutes another file for a missing or empty attachment", () => {
    for (const path of ["gone.ts", "empty.ts", ".env"]) {
      expect(
        buildContext(
          [
            ...files,
            { path: "empty.ts", content: " " },
            { path: ".env", content: "TOKEN=value" },
          ],
          "login",
          { path },
        ),
      ).toEqual([]);
    }
  });
});
