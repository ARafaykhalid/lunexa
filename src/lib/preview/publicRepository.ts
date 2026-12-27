import "server-only";
import { cacheLife } from "next/cache";
import { importRepository } from "@/lib/github/importRepository";
import { exclusionReason, sanitizeEnvironmentExample } from "@/lib/indexing/exclusions";
import { repositorySchema } from "@/schemas/repository";

export const previewName = "sindresorhus/escape-string-regexp";
/** Only this public repository is fetched, without credentials or workspace persistence. */
export async function publicPreviewRepository() {
  "use cache";
  cacheLife("hours");
  const repository = repositorySchema.parse(await importRepository(previewName));
  if (repository.isPrivate || repository.fullName.toLowerCase() !== previewName) throw new Error("Unexpected preview repository");
  const files = repository.files.flatMap((file) => {
    if (file.excluded || file.content === undefined || file.content.includes("\0") || file.content.length > 32_000 || exclusionReason(file.path, Buffer.byteLength(file.content, "utf8")) !== null) return [];
    return [{ path: file.path, size: file.size, content: sanitizeEnvironmentExample(file.path, file.content) }];
  }).slice(0, 100);
  if (!files.length) throw new Error("No readable preview files");
  return { name: repository.fullName, files, partial: repository.partial || repository.files.length > files.length };
}
