import { z } from "zod";
export const citationSchema = z.object({
  path: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
});
export const answerSchema = z.object({
  claims: z
    .array(
      z.object({
        text: z.string().min(1).max(3000),
        citations: z.array(citationSchema).min(1).max(10),
      }),
    )
    .max(12),
  uncertainty: z.string().max(3000),
});
export type Answer = z.infer<typeof answerSchema>;
