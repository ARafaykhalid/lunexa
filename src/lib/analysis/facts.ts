import { languageForFile } from "./languages";
import { z } from "zod";
import { isApiRoutePath } from "./apiRoute";

export interface SourceFile {
  path: string;
  content?: string;
  excluded?: string;
}
export interface RepositoryFacts {
  files: number;
  included: number;
  technologies?: string[];
  languages: { name: string; files: number }[];
  directories: string[];
  entryPoints: string[];
  apiRoutes: string[];
  manifests: {
    path: string;
    name?: string;
    scripts: { name: string; command: string }[];
    dependencies: number;
    packages?: string[];
  }[];
}
const tools = new Map(
  Object.entries({
    react: "React",
    next: "Next.js",
    vue: "Vue",
    nuxt: "Nuxt",
    express: "Express",
    "@nestjs/core": "NestJS",
    "@angular/core": "Angular",
    tailwindcss: "Tailwind CSS",
    vite: "Vite",
    svelte: "Svelte",
    prisma: "Prisma",
    vitest: "Vitest",
    jest: "Jest",
    electron: "Electron",
    redux: "Redux",
  }),
);
const manifestSchema = z.object({
  name: z.string().optional(),
  scripts: z.record(z.string(), z.string()).optional(),
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
});

/** Facts come only from retained files. Language detection is extension-based. */
export function deriveFacts(files: SourceFile[]): RepositoryFacts {
  const technologies = new Set<string>();
  const counts = new Map<string, number>();
  const manifests: RepositoryFacts["manifests"] = [];
  let included = 0;
  const directories = new Set<string>();
  const entryPoints: string[] = [];
  const apiRoutes: string[] = [];
  for (const file of files) {
    if (file.path.includes("/")) directories.add(file.path.split("/")[0]!);
    if (file.content === undefined) continue;
    if (
      /^(?:src\/)?(?:index|main|app|server)\.(?:[cm]?[jt]sx?|py|go|rs)$/i.test(
        file.path,
      ) ||
      /^(?:next\.config\.[cm]?[jt]s|Cargo\.toml|go\.mod|pyproject\.toml)$/i.test(
        file.path,
      )
    )
      entryPoints.push(file.path);
    if (isApiRoutePath(file.path)) apiRoutes.push(file.path);
    included++;
    const language = languageForFile(file.path);
    if (typeof language === "string")
      counts.set(language, (counts.get(language) ?? 0) + 1);
    if (/(^|\/)Dockerfile$/.test(file.path)) technologies.add("Docker");
    if (/\.csproj$/i.test(file.path)) technologies.add(".NET");
    if (
      /\.vcxproj$/i.test(file.path) &&
      file.content.includes("WindowsTargetPlatformVersion")
    )
      technologies.add("Windows");
    if (file.path === "package.json" || file.path.endsWith("/package.json")) {
      try {
        const data = manifestSchema.safeParse(JSON.parse(file.content));
        if (!data.success) continue;
        for (const [key, label] of tools) {
          if (
            data.data.name === key ||
            Object.hasOwn(data.data.dependencies ?? {}, key) ||
            Object.hasOwn(data.data.devDependencies ?? {}, key)
          )
            technologies.add(label);
        }
        const packages = Object.keys({
          ...data.data.dependencies,
          ...data.data.devDependencies,
        });
        manifests.push({
          packages: [
            ...new Set(packages.map((key) => tools.get(key) ?? key)),
          ].slice(0, 24),
          path: file.path,
          name: data.data.name,
          scripts: Object.entries(data.data.scripts ?? {}).map(
            ([name, command]) => ({ name, command }),
          ),
          dependencies: packages.length,
        });
      } catch {
        /* Invalid manifests do not become facts. */
      }
    }
  }
  return {
    files: files.length,
    included,
    directories: [...directories].sort(),
    entryPoints: entryPoints.sort(),
    apiRoutes: apiRoutes.sort(),
    technologies: [...technologies].sort(),
    languages: [...counts]
      .map(([name, count]) => ({ name, files: count }))
      .sort((a, b) => b.files - a.files || a.name.localeCompare(b.name)),
    manifests,
  };
}
