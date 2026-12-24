import { z } from "zod";
import { diagramSchema } from "./diagram";
import { gitDiagramSchema } from "./gitdiagram";

const snapshot = z.object({
  snapshotAt: z.iso.datetime(),
  snapshotKey: z.string().max(100).optional(),
  generatedAt: z.iso.datetime(),
});

export const diagramArtifactSchema = z.union([
  snapshot.extend({ diagram: diagramSchema }),
  snapshot.extend({ gitDiagram: gitDiagramSchema }),
]);
export type DiagramArtifact = z.infer<typeof diagramArtifactSchema>;
