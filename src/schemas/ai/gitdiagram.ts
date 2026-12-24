import { z } from "zod";

const id = z.string().regex(/^[\w.-]{1,180}$/);
const coordinate = z.number().min(-100_000).max(100_000);
const length = z.number().positive().max(100_000);
const box = z.object({ x: coordinate, y: coordinate, w: length, h: length });
const svgPath = z
  .string()
  .max(4096)
  .regex(/^M[\s\d.,eE+\-]+(?:L[\s\d.,eE+\-]+)+$/)
  .refine((path) =>
    (path.match(/[+-]?(?:\d*\.)?\d+(?:[eE][+-]?\d+)?/g) ?? []).every(
      (value) => Math.abs(Number(value)) <= 100_000,
    ),
  );
const widths = z
  .array(z.tuple([z.string().max(1024), z.number().min(0).max(20_000)]))
  .max(2000);
const spacing = z.object({
  scale: z.number().min(0.1).max(3),
  stretch: z.number().min(0.5).max(4),
});

export const gitDiagramSchema = z.object({
  repository: z.string().regex(/^[\w-]{1,39}\/[\w.-]{1,100}$/),
  mermaid: z.string().min(1).max(100_000),
  explanation: z.string().max(20_000).nullable(),
  layout: z
    .object({
      viewBox: box,
      groups: z
        .array(box.extend({ id, label: z.string().min(1).max(280) }))
        .max(40),
      nodes: z
        .array(
          box.extend({
            id,
            title: z.string().min(1).max(280),
            detail: z.string().max(500).nullable(),
            file: z.string().max(4096).nullable(),
            href: z.string().max(8192).nullable(),
            tone: z.enum([
              "toneBlue",
              "toneAmber",
              "toneMint",
              "toneRose",
              "toneIndigo",
              "toneTeal",
              "toneNeutral",
            ]),
            shape: z.enum(["rect", "circle", "database", "hexagon"]),
          }),
        )
        .min(1)
        .max(120),
      edges: z
        .array(
          z.object({
            id,
            from: id,
            to: id,
            d: svgPath,
            dashed: z.boolean().optional(),
          }),
        )
        .max(240),
      labels: z.array(box.extend({ id, text: z.string().max(280) })).max(240),
    })
    .superRefine(({ nodes, groups, edges, labels }, context) => {
      const partIds = new Set(nodes.map((node) => node.id));
      const edgeIds = new Set(edges.map((edge) => edge.id));
      const all = new Set([
        ...partIds,
        ...groups.map((group) => group.id),
        ...edgeIds,
      ]);
      if (
        all.size !== nodes.length + groups.length + edges.length ||
        edges.some(
          (edge) => !partIds.has(edge.from) || !partIds.has(edge.to),
        ) ||
        labels.some((label) => !edgeIds.has(label.id)) ||
        new Set(labels.map((label) => label.id)).size !== labels.length
      ) {
        context.addIssue({
          code: "custom",
          message: "Invalid diagram references.",
        });
      }
    }),
  text: z.object({
    size: z.number().min(0.5).max(3),
    widths: z.object({
      title: widths,
      file: widths,
      label: widths,
      group: widths,
    }),
  }),
  phone: spacing,
  desk: spacing,
});

export type GitDiagram = z.infer<typeof gitDiagramSchema>;
