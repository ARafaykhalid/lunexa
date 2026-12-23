import { expect, it } from "vitest";
import { createOnboardingGuide } from "./guide";
it("uses real manifests and never includes environment values", () => {
  const guide = createOnboardingGuide("owner/repo", "main", [
    { path: "README.md", content: "Read me" },
    {
      path: "package.json",
      content: JSON.stringify({ scripts: { test: "vitest" } }),
    },
    {
      path: ".env.example",
      content: "TOKEN=secret-value\n# comment\nPORT=3000",
    },
  ]);
  expect(guide).toContain("README.md");
  expect(guide).toContain("`test`: `vitest`");
  expect(guide).toContain("`TOKEN`");
  expect(guide).not.toContain("secret-value");
  expect(guide).not.toContain("3000");
});
it("cites variable names and omits multiline values, comments and local environment files", () => {
  const local = { path: ".env.local", get content(): string { throw new Error("local content must not be read"); } };
  const nestedLocal = { path: "node_modules/pkg/.env.local", get content(): string { throw new Error("nested local content must not be read"); } };
  const guide = createOnboardingGuide("owner/repo", "main", [
    { path: ".env.example", content: '# canary_comment_secret\nTOKEN="canary_secret_start\nFAKE_VAR=canary_secret_inner\nclosing"\nexport PORT=3000 # canary_comment\nPORT=duplicate' },
    { path: "service/.env.example", content: "SERVICE_KEY=canary_nested_value\n" },
    local,
    nestedLocal,
  ]);
  expect(guide).toContain("## Environment setup");
  expect(guide).toContain("`TOKEN` — `.env.example:2`");
  expect(guide).toContain("`PORT` — `.env.example:5`");
  expect(guide).toContain("`SERVICE_KEY` — `service/.env.example:1`");
  expect(guide).not.toContain("FAKE_VAR");
  expect(guide).not.toContain("canary_");
  expect(guide).not.toContain("3000");
  expect(guide).not.toContain(".env.local");
});
it("builds setup, commands, reading order, architecture and workflows only from retained source", () => {
  const readme = "# Project\n\n## Requirements\nUse a supported runtime.\n\n## Installation\nFollow setup.\n\n## Architecture\nSee entrypoint.\n\n## Development\nUse the scripts.\n";
  const manifest = '{\n  "engines": { "node": ">=24" },\n  "scripts": {\n    "test": "vitest run",\n    "build": "next build"\n  }\n}';
  const guide = createOnboardingGuide("owner/repo", "main", [
    { path: "README.md", content: readme },
    { path: "package.json", content: manifest },
    { path: "src/index.ts", content: "export {};" },
    { path: "src/app/api/users/route.ts", content: "export function GET() {}" },
    { path: ".github/workflows/test.yml", content: "name: test\non: push\n" },
    { path: ".env.example", content: "TOKEN=canary_value\n" },
  ]);
  for (const title of ["Introduction", "Prerequisites", "Installation", "Environment setup", "Commands", "Files to read first", "Architecture", "Common workflows"])
    expect(guide).toContain(`## ${title}`);
  for (const evidence of ["`README.md:1`", "`README.md:3`", "`README.md:6`", "`README.md:9`", "`README.md:12`", "`package.json:2`", "`package.json:4`", "`src/index.ts:1`", "`src/app/api/users/route.ts:1`", "`.github/workflows/test.yml:2`", "`.env.example:1`"])
    expect(guide).toContain(evidence);
  expect(guide).not.toContain("canary_value");
});
it("omits unsupported sections and ignores headings inside code fences or excluded files", () => {
  const guide = createOnboardingGuide("owner/repo", "main", [
    { path: "README.md", content: "# Project\n\n```md\n## Installation\n## Requirements\n```\n" },
    { path: "node_modules/pkg/package.json", content: '{"scripts":{"test":"not-retained"}}' },
    { path: ".github/workflows/test.yml", excluded: "not retained" },
  ]);
  expect(guide).not.toContain("## Prerequisites");
  expect(guide).not.toContain("## Installation");
  expect(guide).not.toContain("## Commands");
  expect(guide).not.toContain("## Architecture");
  expect(guide).not.toContain("## Common workflows");
  expect(guide).not.toContain("not-retained");
});
it("does not cite the wrong script line when JSON contains duplicate script names", () => {
  const guide = createOnboardingGuide("owner/repo", "main", [
    { path: "package.json", content: '{\n"scripts": {\n"test": "old",\n"test": "new"\n}\n}' },
  ]);
  expect(guide).not.toContain("`test`: `new` — `package.json:3`");
});
