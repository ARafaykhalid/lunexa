import Image from "next/image";
import { FileCode2 } from "lucide-react";

const icons = new Map(
  Object.entries({
    eslint: "eslint",
    webpack: "webpack",
    babel: "babel",
    mongoose: "mongoose",
    mongodb: "mongodb",
    postgresql: "postgresql",
    redis: "redis",
    mysql: "mysql",
    lodash: "lodash",
    mocha: "mocha",
    npm: "npm",
    pnpm: "pnpm",
    yarn: "yarn",
    socketio: "socketio",
    firebase: "firebase",
    supabase: "supabase",
    TypeScript: "typescript",
    JavaScript: "javascript",
    Python: "python",
    Rust: "rust",
    Go: "go",
    Java: "java",
    Kotlin: "kotlin",
    C: "c",
    Ruby: "ruby",
    PHP: "php",
    JSON: "json",
    YAML: "yaml",
    React: "react",
    Express: "express",
    Vue: "vuejs",
    Angular: "angular",
    Vite: "vite",
    Svelte: "svelte",
    Prisma: "prisma",
    Vitest: "vitest",
    Electron: "electron",
    Docker: "docker",
    Swift: "swift",
    Dart: "dart",
    Flutter: "flutter",
    "C/C++": "c",
    "C++": "cplusplus",
    "C#": "csharp",
    Shell: "bash",
    CSS: "css3",
    HTML: "html5",
    Markdown: "markdown",
    "Next.js": "nextjs",
    "Node.js": "nodejs",
    "Tailwind CSS": "tailwindcss",
    Windows: "windows11",
    ".NET": "dotnetcore",
    Nuxt: "nuxtjs",
    NestJS: "nestjs",
    Redux: "redux",
  }),
);

export function TechnologyIcon({
  name,
  small = false,
}: {
  name?: string;
  small?: boolean;
}) {
  const icon = name && (icons.get(name) ?? icons.get(name.toLowerCase()));
  return icon ? (
    <Image
      src={`/stack/${icon}.svg`}
      alt=""
      width={small ? 16 : 24}
      height={small ? 16 : 24}
      unoptimized
      className={small ? "file-logo" : "technology-icon"}
    />
  ) : (
    <FileCode2 aria-hidden className="size-4" />
  );
}

export function Stack({
  items,
}: {
  items: { name: string; files?: number }[];
}) {
  if (!items.length) return null;
  return (
    <ul aria-label="Technology stack" className="flex flex-wrap gap-2">
      {items.map(({ name, files }) => {
        return (
          <li
            key={name}
            className="inline-flex max-w-full break-all min-h-9 items-center gap-2 rounded-xl bg-surface-raised px-2.5 py-1.5 text-xs font-medium"
          >
            <TechnologyIcon name={name} />
            {name}
            {files !== undefined && (
              <span className="font-mono text-fg-secondary">
                {files}
                <span className="sr-only"> files</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
