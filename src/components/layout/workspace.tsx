"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { WorkspaceHeader, Introduction } from "./workspaceHeader";
import { RepositoryLookup } from "./repositoryLookup";
import { GithubLink } from "./githubLink";
import { SettingsPopup } from "./settingsPopup";

type View = "home" | "settings";

export function Workspace() {
  const router = useRouter();
  const view: View = usePathname() === "/settings" ? "settings" : "home";
  const [settings, setSettings] = useState(view === "settings");
  const navigate = (next: View) => {
    setSettings(next === "settings");
    if (next === "home" && view === "settings") router.replace("/");
  };
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <WorkspaceHeader>
        <GithubLink />
        <SettingsPopup
          legacy
          open={settings}
          onChange={(next) => navigate(next ? "settings" : "home")}
        />
      </WorkspaceHeader>
      <main>
        <div className="home-grid">
          <Introduction />
          <RepositoryLookup diagramFirst />
        </div>
      </main>
    </div>
  );
}
