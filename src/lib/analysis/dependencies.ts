import "server-only";
import { satisfies, valid, validRange } from "semver";
import { z } from "zod";
import type { SourceFile } from "./facts";

export interface DependencyResult {
  name: string;
  declared: string;
  manifest: string;
  latest?: string;
  status: "within-range" | "outside-range" | "unsupported" | "unavailable";
}
const shared = globalThis as typeof globalThis & {
  repolensNpmVersions?: Map<string, { version: string; expiresAt: number }>;
};
const cache = (shared.repolensNpmVersions ??= new Map<
  string,
  { version: string; expiresAt: number }
>());
const npmName = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/i;
async function boundedJson(response: Response): Promise<unknown> {
  const maxBytes = 1024 * 1024;
  const length = Number(response.headers.get("content-length"));
  if (length > maxBytes || !response.body)
    throw new Error("Registry response too large");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Registry response too large");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

/** Check declared ranges, not the versions actually installed. Registry requests are opt-in. */
export async function checkDependencies(
  files: SourceFile[],
  options: { signal?: AbortSignal; fetcher?: typeof fetch; cache?: boolean } = {},
): Promise<{ dependencies: DependencyResult[]; partial: boolean }> {
  const entries: { name: string; declared: string; manifest: string }[] = [];
  for (const file of files) {
    if (
      file.content === undefined ||
      !(file.path === "package.json" || file.path.endsWith("/package.json"))
    )
      continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(file.content);
    } catch {
      continue;
    }
    const manifest = z
      .object({
        dependencies: z.record(z.string(), z.unknown()).optional(),
        devDependencies: z.record(z.string(), z.unknown()).optional(),
        optionalDependencies: z.record(z.string(), z.unknown()).optional(),
        peerDependencies: z.record(z.string(), z.unknown()).optional(),
      })
      .safeParse(parsed);
    if (!manifest.success) continue;
    for (const section of [
      manifest.data.dependencies,
      manifest.data.devDependencies,
      manifest.data.optionalDependencies,
      manifest.data.peerDependencies,
    ]) {
      for (const [name, declared] of Object.entries(section ?? {})) {
        if (
          typeof declared === "string" &&
          name.length <= 214 &&
          declared.length <= 200 &&
          npmName.test(name)
        )
          entries.push({ name, declared, manifest: file.path });
      }
    }
  }
  const candidates = [
    ...new Set(
      entries
        .filter((entry) => validRange(entry.declared) !== null)
        .map((entry) => entry.name),
    ),
  ];
  const names = candidates.slice(0, 100);
  const versions = new Map<string, string | null>();
  let cursor = 0;
  async function worker() {
    for (;;) {
      const index = cursor++;
      const name = names[index];
      if (!name) return;
      options.signal?.throwIfAborted();
      const cached = options.fetcher || options.cache === false ? undefined : cache.get(name);
      if (cached && cached.expiresAt > Date.now()) {
        versions.set(name, cached.version);
        continue;
      }
      try {
        const signal = options.signal
          ? AbortSignal.any([options.signal, AbortSignal.timeout(15_000)])
          : AbortSignal.timeout(15_000);
        const response = await (options.fetcher ?? fetch)(
          `https://registry.npmjs.org/${encodeURIComponent(name)}/latest`,
          {
            headers: { Accept: "application/json" },
            redirect: "manual",
            cache: "no-store",
            signal,
          },
        );
        const parsed = response.ok
          ? z
              .object({ version: z.string().max(200) })
              .safeParse(await boundedJson(response))
          : null;
        const version = parsed?.success ? valid(parsed.data.version) : null;
        versions.set(name, version);
        if (version && !options.fetcher && options.cache !== false) {
          if (cache.size >= 1000) cache.delete(cache.keys().next().value!);
          cache.set(name, { version, expiresAt: Date.now() + 60 * 60 * 1000 });
        }
      } catch {
        options.signal?.throwIfAborted();
        versions.set(name, null);
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(4, names.length) }, () => worker()),
  );
  const results = entries.map((entry): DependencyResult => {
    if (validRange(entry.declared) === null)
      return { ...entry, status: "unsupported" };
    const latest = versions.get(entry.name);
    if (!latest) return { ...entry, status: "unavailable" };
    return {
      ...entry,
      latest,
      status: satisfies(latest, entry.declared)
        ? "within-range"
        : "outside-range",
    };
  });
  return {
    dependencies: results.slice(0, 500),
    partial: candidates.length > names.length || results.length > 500,
  };
}
