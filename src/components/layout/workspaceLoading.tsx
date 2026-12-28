import { Skeleton } from "@/components/ui";
import { Introduction, WorkspaceHeader } from "./workspaceHeader";

export function RepositoryRows() {
  return (
    <div className="mt-8 space-y-3" role="status" aria-label="Loading repositories">
      <Skeleton className="mb-5 h-5 w-36" />
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-3 py-2">
          <Skeleton className="size-9 rounded-lg" />
          <Skeleton className={row === 1 ? "h-4 w-1/4" : "h-4 w-1/3"} />
          <Skeleton className="ml-auto h-7 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function WorkspaceLoading() {
  return (
    <>
      <WorkspaceHeader>
        <Skeleton className="h-8 w-16 rounded-full" />
        <Skeleton className="size-8 rounded-full" />
      </WorkspaceHeader>
      <main className="home-grid" aria-busy="true">
        <Introduction />
        <div className="import-block">
          <div className="import-bar">
            <Skeleton className="mx-3 h-4 w-44 max-[950px]:my-3.5 max-[950px]:self-start" />
            <Skeleton className="ml-auto h-11 w-full rounded-full min-[951px]:w-44" />
          </div>
          <Skeleton className="mt-4 h-5 w-40" />
        </div>
        <RepositoryRows />
      </main>
    </>
  );
}

export function RepositoryLoading() {
  return (
    <div role="status" aria-label="Loading repository" className="grid min-h-0 flex-1 gap-4 p-5 md:grid-cols-[1fr_3fr_1fr]">
      <Skeleton className="hidden rounded-xl md:block" />
      <Skeleton className="h-[65dvh] rounded-xl" />
      <Skeleton className="hidden rounded-xl md:block" />
    </div>
  );
}
