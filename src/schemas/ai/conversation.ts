import { z } from "zod";
import { answerSchema } from "./answer";
export const savedAnswerSchema = answerSchema.extend({
  discardedCitations: z.number().int().nonnegative(),
});
export const sourceReferenceSchema = z.object({
  path: z.string().min(1).max(4096),
  line: z.number().int().min(1).max(1_000_000).optional(),
  endLine: z.number().int().min(1).max(1_000_000).optional(),
}).strict().refine((reference) => reference.endLine === undefined || (reference.line !== undefined && reference.endLine >= reference.line && reference.endLine - reference.line < 45));
export const conversationSchema = z.object({
  id: z.uuid(),
  repoId: z.string().regex(/^\d{1,20}$/),
  title: z.string().min(1).max(100),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  snapshotAt: z.iso.datetime(),
  snapshotKey: z.string().max(100).optional(),
  turns: z
    .array(
      z.object({
        question: z.string().min(1).max(2000),
        answer: savedAnswerSchema,
        turnId: z.uuid().optional(),
        turnVersion: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
        reference: sourceReferenceSchema.optional(),
      }),
    )
    .max(100),
});
export type Conversation = z.infer<typeof conversationSchema>;
