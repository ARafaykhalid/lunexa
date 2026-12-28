"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import {
  ResizableGroup,
  ResizableHandle,
  ResizablePanel,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { defaultPanelLayout, useLayoutStore } from "@/stores/layout";

const mediaQuery = "(min-width: 768px)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(mediaQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function isDesktop() {
  return window.matchMedia(mediaQuery).matches;
}
function serverSnapshot() {
  return false;
}

/** Repository screens provide their own real content; this component only arranges it. */
export function RepositoryPanes({
  repoId,
  focused = false,
  explorer,
  content,
  assistant,
  activePane,
  onPaneChange,
}: {
  repoId: string;
  focused?: boolean;
  explorer: ReactNode;
  content: ReactNode;
  assistant: ReactNode;
  activePane: string;
  onPaneChange: (pane: string) => void;
}) {
  const layout = useLayoutStore(
    (state) => state.layouts[repoId] ?? defaultPanelLayout,
  );
  const setLayout = useLayoutStore((state) => state.setLayout);
  const desktop = useSyncExternalStore(subscribe, isDesktop, serverSnapshot);
  if (desktop)
    return (
      <ResizableGroup
        className="h-full min-h-0"
        layout={layout}
        onLayout={(sizes) => setLayout(repoId, sizes)}
      >
        <ResizablePanel className={focused ? "hidden" : undefined} minSize={12} maxSize={40}>
          {explorer}
        </ResizablePanel>
        <ResizableHandle className={focused ? "hidden" : undefined} aria-label="Resize explorer" />
        <ResizablePanel className={focused ? "flex-1!" : undefined} minSize={30}>{content}</ResizablePanel>
        <ResizableHandle className={focused ? "hidden" : undefined} aria-label="Resize assistant" />
        <ResizablePanel className={focused ? "hidden" : undefined} minSize={12} maxSize={40}>
          {assistant}
        </ResizablePanel>
      </ResizableGroup>
    );
  return (
    <Tabs
      value={activePane}
      onValueChange={onPaneChange}
      className="flex h-full min-h-0 flex-col"
    >
      <TabsList aria-label="Repository panes" className="mx-3 my-2 grid grid-cols-3">
        <TabsTrigger value="explorer">Files</TabsTrigger>
        <TabsTrigger value="content">Content</TabsTrigger>
        <TabsTrigger value="assistant">Tools</TabsTrigger>
      </TabsList>
      <TabsContent value="explorer" className="min-h-0 flex-1">
        {explorer}
      </TabsContent>
      <TabsContent value="content" className="min-h-0 flex-1">
        {content}
      </TabsContent>
      <TabsContent value="assistant" className="min-h-0 flex-1">
        {assistant}
      </TabsContent>
    </Tabs>
  );
}
