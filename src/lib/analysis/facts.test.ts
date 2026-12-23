import { expect, it } from "vitest";
import { deriveFacts } from "./facts";

it("derives source-backed facts without using excluded content or malformed manifests", () => {
  const facts = deriveFacts([
    { path: "src/app.ts", content: "export {}" },
    {
      path: "package.json",
      content: JSON.stringify({
        name: "demo",
        scripts: { test: "vitest run" },
        dependencies: { x: "1" },
      }),
    },
    { path: "bad/package.json", content: "{" },
    { path: ".env", excluded: "sensitive file" },
  ]);
  expect(facts.included).toBe(3);
  expect(facts.languages).toContainEqual({ name: "TypeScript", files: 1 });
  expect(facts.manifests).toEqual([
    {
      path: "package.json",
      name: "demo",
      scripts: [{ name: "test", command: "vitest run" }],
      dependencies: 1,
      packages: ["x"],
    },
  ]);
});

it("matches stack badges to retained manifest keys and project files", () => {
  const facts = deriveFacts([
    {
      path: "app/package.json",
      content: JSON.stringify({
        dependencies: { react: "18", "react-fake": "1" },
        devDependencies: { vite: "5" },
      }),
    },
    { path: "Dockerfile", content: "FROM scratch" },
    { path: "ignored/package.json", excluded: "generated" },
    {
      path: "app.vcxproj",
      content:
        "<WindowsTargetPlatformVersion>10.0</WindowsTargetPlatformVersion>",
    },
  ]);
  expect(facts.technologies).toEqual(["Docker", "React", "Vite", "Windows"]);
});
