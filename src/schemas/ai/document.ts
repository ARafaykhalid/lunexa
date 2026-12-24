import { z } from "zod";
import { savedAnswerSchema } from "./conversation";
import { isApiRoutePath } from "@/lib/analysis/apiRoute";
export const documentScope = z.enum([
  "repository",
  "installation",
  "architecture",
  "file",
  "endpoint",
  "symbol",
]);
export const documentSymbolName = z.string().trim().min(1).max(200).regex(/^[A-Za-z_$][\w$]*[!?=]?$/);
export const documentSchema = z.object({
  id: z.uuid(),
  repoId: z.string().regex(/^\d{1,20}$/),
  snapshotAt: z.iso.datetime(),
  snapshotKey: z.string().max(100).optional(),
  createdAt: z.iso.datetime(),
  scope: documentScope,
  path: z.string().max(500).optional(),
  symbol: documentSymbolName.optional(),
  answer: savedAnswerSchema,
}).refine((document) => document.scope !== "endpoint" || (document.path !== undefined && isApiRoutePath(document.path)), { message: "An endpoint document requires an API route file path.", path: ["path"] }).refine((document) => document.scope !== "symbol" || Boolean(document.path && document.symbol), { message: "A symbol document requires a file path and symbol name.", path: ["symbol"] });
export type GeneratedDocument = z.infer<typeof documentSchema>;
