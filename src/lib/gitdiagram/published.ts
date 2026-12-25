import "server-only";
import { z } from "zod";
import { gitDiagramSchema } from "@/schemas/ai/gitdiagram";
import type { Repository } from "@/schemas/repository";
import { exclusionReason } from "@/lib/indexing/exclusions";

const limit = 3 * 1024 * 1024;
const version = z.iso.datetime();
const pageProps = z.object({
  username: z.string(),
  repo: z.string(),
  initialState: z.object({
    visibility: z.literal("public"),
    diagram: z.string(),
    explanation: z.string().nullable(),
    lastSuccessfulAt: version,
  }),
  firstDrawing: z.object({
    layout: gitDiagramSchema.shape.layout,
    text: gitDiagramSchema.shape.text,
    candidates: z.array(gitDiagramSchema.shape.desk).max(200),
    phone: z.number().int().min(0),
    desk: z.number().int().min(0),
  }),
});

async function readPage(response: Response) {
  if (!response.body) throw new Error("EMPTY_RESPONSE");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let html = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return html + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new Error("REFERENCE_TOO_LARGE");
      }
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function findProps(
  value: unknown,
  repository: string,
  depth = 0,
): z.infer<typeof pageProps> | undefined {
  if (!value || typeof value !== "object" || depth > 40) return;
  if ("initialState" in value) {
    const parsed = pageProps.safeParse(value);
    if (
      parsed.success &&
      `${parsed.data.username}/${parsed.data.repo}`.toLowerCase() === repository
    )
      return parsed.data;
  }
  for (const child of Object.values(value)) {
    const found = findProps(child, repository, depth + 1);
    if (found) return found;
  }
}

/** Read the public page's serialized viewer props without running its scripts. */
export function extractPublishedDiagram(html: string, repository: string) {
  const chunks: string[] = [];
  const marker = "self.__next_f.push(";
  for (let start = html.indexOf(marker); start !== -1;) {
    const end = html.indexOf("</script>", start);
    if (end === -1) break;
    const payload = html.slice(start + marker.length, end);
    if (payload.startsWith('[1,"') && payload.endsWith(")")) {
      const [, chunk] = JSON.parse(payload.slice(0, -1)) as [number, string];
      chunks.push(chunk);
    }
    start = html.indexOf(marker, end + "</script>".length);
  }
  const flight = Buffer.from(chunks.join(""));
  const texts = new Map<string, string>();
  let props: z.infer<typeof pageProps> | undefined;
  for (let start = 0; start < flight.length;) {
    const header = /^([a-f\d]+):(?:T([a-f\d]+),)?/.exec(
      flight.toString("ascii", start, start + 32),
    );
    const next = flight.indexOf(10, start);
    if (header?.[2]) {
      const payload = start + header[0].length;
      const end = payload + Number.parseInt(header[2], 16);
      if (end > flight.length || end <= start) break;
      texts.set(header[1]!, flight.toString("utf8", payload, end));
      start = end;
      continue;
    }
    const end = next === -1 ? flight.length : next;
    if (header && !props) {
      const row = flight.toString("utf8", start + header[0].length, end);
      if (
        row.includes('"initialState"') &&
        (row.startsWith("[") || row.startsWith("{"))
      ) {
        props = findProps(JSON.parse(row), repository);
      }
    }
    start = end + 1;
  }
  if (!props) return null;
  const { initialState, firstDrawing } = props;
  const reference = /^\$([a-f\d]+)$/.exec(initialState.diagram);
  const mermaid = reference ? texts.get(reference[1]!) : initialState.diagram;
  return {
    generatedAt: initialState.lastSuccessfulAt,
    gitDiagram: gitDiagramSchema.parse({
      repository,
      mermaid,
      explanation: initialState.explanation,
      layout: firstDrawing.layout,
      text: firstDrawing.text,
      phone: firstDrawing.candidates[firstDrawing.phone],
      desk: firstDrawing.candidates[firstDrawing.desk],
    }),
  };
}

export async function loadPublishedDiagram(
  repo: Repository,
  signal: AbortSignal,
) {
  const repository = repo.fullName.toLowerCase();
  if (
    repo.isPrivate ||
    (repo.branch ?? repo.defaultBranch) !== repo.defaultBranch ||
    !/^[\w-]{1,39}\/[\w.-]{1,100}$/.test(repository) ||
    repository.split("/").some((part) => part === "." || part === "..")
  )
    return null;

  const url = new URL(`https://gitdiagram.com/${repository}`);
  const response = await fetch(url, {
    signal,
    redirect: "error",
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("text/html")
  )
    throw new Error("REFERENCE_UNAVAILABLE");

  const artifact = extractPublishedDiagram(
    await readPage(response),
    repository,
  );
  if (!artifact) return null;

  const paths = new Set(
    repo.files
      .filter(
        (file) =>
          file.content !== undefined &&
          !file.excluded &&
          exclusionReason(file.path, file.size) === null,
      )
      .map((file) => file.path),
  );
  const prefix = `/${repository}/blob/${repo.defaultBranch}/`;
  for (const node of artifact.gitDiagram.layout.nodes) {
    const link = node.href;
    node.href = null;
    if (!link) continue;
    try {
      const url = new URL(link);
      const path = decodeURIComponent(url.pathname);
      if (
        url.origin === "https://github.com" &&
        path.slice(0, repository.length + 1).toLowerCase() ===
          `/${repository}` &&
        path.slice(repository.length + 1, prefix.length) ===
          prefix.slice(repository.length + 1)
      ) {
        const file = path.slice(prefix.length);
        if (paths.has(file)) node.href = file;
      }
    } catch {
      // The diagram remains visible when a source link cannot be resolved.
    }
  }
  return artifact;
}
