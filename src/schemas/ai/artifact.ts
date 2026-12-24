import { z } from "zod";
import { conversationSchema } from "./conversation";
import { documentSchema } from "./document";
import { overviewSchema } from "./overview";
import { diagramArtifactSchema } from "./diagramArtifact";

export const artifactSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("conversation"), value: conversationSchema }).strict(),
  z.object({ kind: z.literal("document"), value: documentSchema }).strict(),
  z.object({ kind: z.literal("overview"), repoId: z.string().regex(/^\d{1,20}$/), value: overviewSchema }).strict(),
  z.object({ kind: z.literal("diagram"), repoId: z.string().regex(/^\d{1,20}$/), value: diagramArtifactSchema }).strict(),
]);
export type BrowserArtifact = z.infer<typeof artifactSchema>;
export function artifactIdentity(artifact: BrowserArtifact) {
  if (artifact.kind === "overview" || artifact.kind === "diagram")
    return { repoId: artifact.repoId, id: artifact.kind, collection: "artifacts" };
  return { repoId: artifact.value.repoId, id: artifact.value.id, collection: artifact.kind === "conversation" ? "conversations" : "documents" };
}
