import { RepositoryLoading } from "@/components/layout/workspaceLoading";
import { Suspense } from "react";
import { RepositoryView } from "@/components/layout/repositoryView";
import { BrowserRepositoryEntry } from "@/components/layout/browserRepositoryEntry";
import { browserMode } from "@/lib/browserMode";
import { connection } from "next/server";

export default function RepositoryPage({
  params,
}: {
  params: Promise<{ repoId: string }>;
}) {
  return (
    <Suspense
      fallback={<RepositoryLoading />}
    >
      <RepositoryPageContent params={params} />
    </Suspense>
  );
}
async function RepositoryPageContent({
  params,
}: {
  params: Promise<{ repoId: string }>;
}) {
  const { repoId } = await params;
  await connection();
  const mode = browserMode();
  if (mode === "unavailable") return <main className="p-6 text-dense text-danger">The workspace is unavailable. Contact the operator to configure browser storage for this deployment.</main>;
  return mode === "browser" ? <BrowserRepositoryEntry repoId={repoId} /> : <RepositoryView repoId={repoId} />;
}
