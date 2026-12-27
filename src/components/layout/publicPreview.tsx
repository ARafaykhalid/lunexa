import { publicPreviewRepository } from "@/lib/preview/publicRepository";
import { buildImportGraph } from "@/lib/analysis/importGraph";
import { getEnv } from "@/lib/env";
import { PreviewExplorer } from "./previewExplorer";

export function PreviewSkeleton({ unavailable = false }: { unavailable?: boolean }) {
  return <section aria-label="Repository preview" className="border-t border-border-subtle py-8"><h2 className="text-base font-semibold">Repository preview</h2><p role={unavailable ? "status" : undefined} className="mt-2 text-dense text-fg-secondary">{unavailable ? "The public repository preview is unavailable. GitHub may be unreachable; try again later." : "Loading a public repository from GitHub…"}</p><div aria-hidden="true" className="mt-4 h-40 animate-pulse rounded-md border border-border-subtle bg-surface motion-reduce:animate-none" /></section>;
}

export async function PublicPreview() {
  const repository = await publicPreviewRepository().catch(() => null);
  return repository ? <PreviewExplorer {...repository} aiConfigured={Boolean(getEnv().geminiKey)} edges={buildImportGraph(repository.files).edges.slice(0, 100)} /> : <PreviewSkeleton unavailable />;
}
