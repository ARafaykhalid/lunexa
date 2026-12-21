"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light" | "system";

interface PreferencesState {
  theme: Theme;
  sidebarCollapsed: boolean;
  assistantDockOpen: boolean;
  setTheme: (theme: Theme) => void;
  toggleSidebar: () => void;
  setAssistantDockOpen: (open: boolean) => void;
}

const storageKey = "repolens:preferences";

/** Interface-wide choices. Persisted; holds no server data. */
export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: "dark",
      sidebarCollapsed: false,
      assistantDockOpen: true,
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setAssistantDockOpen: (assistantDockOpen) => set({ assistantDockOpen }),
    }),
    {
      name: storageKey,
      partialize: (state) => ({
        theme: state.theme,
        sidebarCollapsed: state.sidebarCollapsed,
        assistantDockOpen: state.assistantDockOpen,
      }),
    },
  ),
);

export const preferencesStorageKey = storageKey;
