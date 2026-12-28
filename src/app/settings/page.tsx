import { WorkspaceLoading } from "@/components/layout/workspaceLoading";
import { Workspace } from "@/components/layout/workspace";
import { BrowserWorkspace } from "@/components/layout/browserWorkspace";
import { browserMode } from "@/lib/browserMode";
import { connection } from "next/server";
import { Suspense } from "react";
export default function Settings() {
  return <Suspense fallback={<WorkspaceLoading />}><SettingsContent /></Suspense>;
}
async function SettingsContent() {
  await connection();
  const mode = browserMode();
  if (mode === "unavailable") return <main className="p-6 text-dense text-danger">The workspace is unavailable. Contact the operator to configure browser storage for this deployment.</main>;
  return mode === "browser" ? <BrowserWorkspace settingsOpen /> : <Workspace />;
}
