import { z } from "zod";

export const repositorySchema = z.object({
  id: z.string().regex(/^\d+$/),
  fullName: z.string().min(1).max(150),
  description: z.string().nullable(),
  defaultBranch: z.string(),
  branch: z.string().optional(),
  commitSha: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .optional(),
  snapshotKey: z.string().max(100).optional(),
  isPrivate: z.boolean(),
  language: z.string().nullable(),
  importedAt: z.iso.datetime(),
  partial: z.boolean(),
  warnings: z.array(z.string()),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(4096),
        size: z.number().int().nonnegative(),
        content: z.string().optional(),
        excluded: z.string().optional(),
      }),
    )
    .max(20_000),
});
export type Repository = z.infer<typeof repositorySchema>;
export const repositorySummary = repositorySchema
  .omit({ files: true })
  .extend({ fileCount: z.number(), readableCount: z.number() });
