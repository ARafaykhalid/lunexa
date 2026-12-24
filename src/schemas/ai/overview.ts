import { z } from "zod";
import { savedAnswerSchema } from "./conversation";

export const overviewSchema = z.object({
  snapshotAt: z.iso.datetime(),
  snapshotKey: z.string().max(100).optional(),
  generatedAt: z.iso.datetime(),
  answer: savedAnswerSchema,
});
export type Overview = z.infer<typeof overviewSchema>;
