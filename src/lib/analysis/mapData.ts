import { z } from "zod";
import { layoutDiagram } from "./diagramLayout";
export const graphSchema = z.object({
  graph: z.object({
    nodes: z.array(z.string()),
    edges: z.array(
      z.object({ from: z.string(), to: z.string(), line: z.number() }),
    ),
    apiCalls: z
      .array(
        z
          .object({
            from: z.string().min(1).max(4096),
            to: z.string().min(1).max(4096),
            line: z.number().int().positive().max(1_000_000),
            path: z
              .string()
              .max(2048)
              .regex(/^\/api(?:\/|$)/),
          })
          .strict(),
      )
      .default([]),
    externalPackages: z
      .array(
        z
          .object({
            from: z.string().min(1).max(4096),
            line: z.number().int().positive().max(1_000_000),
            package: z.string().min(1).max(214),
            specifier: z.string().min(1).max(2048),
            manifest: z.string().min(1).max(4096),
            manifestLine: z.number().int().positive().max(1_000_000),
          })
          .strict(),
      )
      .default([]),
    components: z
      .array(
        z
          .object({
            from: z.string().min(1).max(4096),
            to: z.string().min(1).max(4096),
            line: z.number().int().positive().max(1_000_000),
            importLine: z.number().int().positive().max(1_000_000),
            component: z.string().regex(/^[A-Z][\w$]{0,199}$/),
          })
          .strict(),
      )
      .default([]),
    database: z
      .array(
        z
          .object({
            from: z.string().min(1).max(4096),
            line: z.number().int().positive().max(1_000_000),
            client: z.string().regex(/^[A-Za-z_$][\w$]{0,199}$/),
            constructorLine: z.number().int().positive().max(1_000_000),
            model: z.string().regex(/^[A-Z][\w]{0,199}$/),
            schema: z.string().min(1).max(4096),
            modelLine: z.number().int().positive().max(1_000_000),
            operation: z.string().max(40),
          })
          .strict(),
      )
      .default([]),
    cycles: z.array(z.array(z.string())),
  }),
});
export type Graph = z.infer<typeof graphSchema>["graph"];

// Rank actual connections before applying display limits. Keep original paths for drill-down.
export function buildMap(
  graph: Graph,
  files = false,
  query = "",
  selected: string | null = null,
  limit = 30,
  includeExtras = false,
) {
  const extra =
    /(?:^|\/)(?:__tests__|tests?|examples?|fixtures?|benchmarks?|spec|demo|samples?)(?:\/|$)|\.(?:spec|test)\./i;
  const core = graph.nodes.filter((path) => !extra.test(path));
  const narrow = !includeExtras && !query && core.length > 1;
  const sources = narrow ? core : graph.nodes;
  const links = [
    ...graph.apiCalls.map((edge) => ({ ...edge, label: "calls" })),
    ...graph.database.map((edge) => ({
      ...edge,
      to: edge.schema,
      label: edge.operation,
    })),
    ...graph.components.map((edge) => ({ ...edge, label: "renders" })),
    ...graph.edges.map((edge) => ({ ...edge, label: "imports" })),
    ...graph.externalPackages.map((edge) => ({
      ...edge,
      to: edge.manifest,
      label: "dependencies",
    })),
  ].filter(
    (edge) => !narrow || (!extra.test(edge.from) && !extra.test(edge.to)),
  );
  const paths = [
    ...new Set([...sources, ...links.flatMap((edge) => [edge.from, edge.to])]),
  ];
  const directory = (path: string) =>
    path.slice(0, path.lastIndexOf("/")) || path;
  const folder = (path: string) =>
    path.includes("/") ? directory(path) : path;
  const folders = new Set(sources.map(folder)).size;
  const flat =
    files ||
    folders < 2 ||
    (folders <= 3 && sources.length > folders && sources.length <= 20);
  // Split large, densely connected folders at their hubs. Keep lower-degree files together.
  const internal = new Map<string, Map<string, Set<string>>>();
  for (const { from, to } of links) {
    const key = folder(from);
    if (key !== folder(to)) continue;
    const degree = internal.get(key) ?? new Map<string, Set<string>>();
    for (const [path, other] of [
      [from, to],
      [to, from],
    ] as const) {
      const adjacent = degree.get(path) ?? new Set<string>();
      adjacent.add(other);
      degree.set(path, adjacent);
    }
    internal.set(key, degree);
  }
  const hubs = new Set<string>();
  if (!flat)
    for (const degree of internal.values()) {
      if (degree.size < 5) continue;
      const ranked = [...degree].sort(
        (a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]),
      );
      for (const [path, adjacent] of ranked.slice(0, folders < 6 ? 8 : 3)) {
        if (adjacent.size >= 2) hubs.add(path);
      }
    }
  const group = (path: string) =>
    flat || hubs.has(path) ? path : folder(path);
  const members = new Map<string, string[]>();
  const score = new Map<string, number>();
  for (const path of paths) {
    const id = group(path);
    const bucket = members.get(id) ?? [];
    bucket.push(path);
    members.set(id, bucket);
  }
  const pairs = new Map<
    string,
    {
      from: string;
      to: string;
      label: string;
      citations: { path: string; startLine: number; endLine: number }[];
    }
  >();
  const neighbors = new Set([selected]);
  for (const link of links) {
    const from = group(link.from),
      to = group(link.to);
    if (from === to) continue;
    if (selected === from) neighbors.add(to);
    if (selected === to) neighbors.add(from);
    const key = JSON.stringify([from, to]);
    if (pairs.has(key)) continue;
    const weight = link.label === "imports" ? 2 : "manifest" in link ? 1 : 5;
    for (const id of [from, to]) score.set(id, (score.get(id) ?? 0) + weight);
    pairs.set(key, {
      from,
      to,
      label: link.label,
      citations: [
        { path: link.from, startLine: link.line, endLine: link.line },
      ],
    });
  }
  const term = query.trim().toLowerCase();
  const matching = [...members.keys()].filter(
    (id) =>
      (!selected || neighbors.has(id)) &&
      (!term ||
        members.get(id)!.some((path) => path.toLowerCase().includes(term))),
  );
  matching.sort(
    (a, b) =>
      Number(b === selected) - Number(a === selected) ||
      (score.get(b) ?? 0) - (score.get(a) ?? 0) ||
      a.localeCompare(b),
  );
  const ids = new Set(matching.slice(0, limit));
  const edges = [...pairs.values()]
    .filter((edge) => ids.has(edge.from) && ids.has(edge.to))
    .slice(0, limit * 3);
  const nodes = [...ids].map((id) => {
    const entries = members.get(id)!;
    const representative = edges.find((edge) => edge.from === id)?.citations[0];
    const path = representative?.path ?? entries[0]!;
    const line = representative?.startLine ?? 1;
    const label = id.endsWith("package.json")
      ? "Dependencies"
      : id.split("/").pop() || id;
    return {
      id,
      label,
      description: id,
      citations: [{ path, startLine: line, endLine: line }],
    };
  });
  return {
    layout: layoutDiagram({ nodes, edges }),
    edges,
    group,
    paths,
    links,
    total: members.size,
    flat,
    extras: core.length > 1 && core.length < graph.nodes.length,
  };
}
