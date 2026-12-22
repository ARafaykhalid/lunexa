import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create } from "tar";
import { afterEach, expect, it } from "vitest";
import { readRepositoryArchive } from "./archive";

let directory = "";
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = "";
});
it("reads source and excludes secrets and binary data before returning an archive", async () => {
  directory = await mkdtemp(join(tmpdir(), "repolens-archive-"));
  await mkdir(join(directory, "repo"));
  await writeFile(
    join(directory, "repo", "main.ts"),
    "export const hello = true;\n",
  );
  await writeFile(join(directory, "repo", ".env"), "DO_NOT_STORE=secret");
  await writeFile(
    join(directory, "repo", ".env.example"),
    "# secret comment\nAPI_KEY=example-secret\nexport PORT=3000\n",
  );
  await writeFile(join(directory, "repo", "data.txt"), Buffer.from([0, 1, 2]));
  await create(
    { cwd: directory, file: join(directory, "fixture.tgz"), gzip: true },
    ["repo"],
  );
  const bytes = await readFile(join(directory, "fixture.tgz"));
  const result = await readRepositoryArchive(new Blob([bytes]).stream());
  expect(
    result.files.find((file) => file.path === "main.ts")?.content,
  ).toContain("export const hello");
  expect(result.files.find((file) => file.path === ".env")).toMatchObject({
    excluded: "sensitive file",
  });
  expect(result.files.find((file) => file.path === "data.txt")).toMatchObject({
    excluded: "binary or invalid UTF-8",
  });
  expect(JSON.stringify(result)).not.toContain("DO_NOT_STORE");
  expect(
    result.files.find((file) => file.path === ".env.example")?.content,
  ).toBe("\nAPI_KEY=\nPORT=\n");
  expect(JSON.stringify(result)).not.toContain("example-secret");
});
