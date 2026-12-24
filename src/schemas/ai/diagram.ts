import { z } from "zod";
import { citationSchema } from "./answer";

const nodeId = z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/);
export const diagramExplanationSchema = z.object({
  text: z.string().min(1).max(360),
  citations: z.array(citationSchema).min(1).max(4),
});
export const diagramSchema = z.object({
  title: z.string().min(1).max(120),
  explanation: z.array(diagramExplanationSchema).min(1).max(8),
  nodes: z
    .array(
      z.object({
        id: nodeId,
        label: z.string().min(1).max(80),
        description: z.string().min(1).max(500),
        citations: z.array(citationSchema).min(1).max(4),
      }),
    )
    .min(1)
    .max(32),
  edges: z
    .array(
      z.object({
        from: nodeId,
        to: nodeId,
        label: z.string().max(100),
        citations: z.array(citationSchema).min(1).max(4),
      }),
    )
    .max(72),
});
export type Diagram = z.infer<typeof diagramSchema>;
export type DiagramExplanation = z.infer<typeof diagramExplanationSchema>;
