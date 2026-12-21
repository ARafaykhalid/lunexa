"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";

const panelLayout = z
  .tuple([
    z.number().min(12).max(40),
    z.number().min(30).max(76),
    z.number().min(12).max(40),
  ])
  .refine(
    (sizes) => Math.abs(sizes.reduce((sum, size) => sum + size, 0) - 100) < 0.1,
  );
const savedLayouts = z.record(z.string().min(1).max(200), panelLayout);
export type PanelLayout = z.infer<typeof panelLayout>;
export const defaultPanelLayout: PanelLayout = [22, 53, 25];

interface LayoutState {
  layouts: Record<string, PanelLayout>;
  setLayout: (repoId: string, sizes: number[]) => void;
}

/** Only pane sizes are persisted; repository data stays on the server. */
export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      layouts: {},
      setLayout: (repoId, sizes) => {
        const parsed = panelLayout.safeParse(sizes);
        if (!repoId || repoId.length > 200 || !parsed.success) return;
        set((state) => ({
          layouts: { ...state.layouts, [repoId]: parsed.data },
        }));
      },
    }),
    {
      name: "repolens:layouts",
      partialize: (state) => ({ layouts: state.layouts }),
      merge: (persisted, current) => {
        const result = z.object({ layouts: savedLayouts }).safeParse(persisted);
        return {
          ...current,
          layouts: result.success ? result.data.layouts : {},
        };
      },
    },
  ),
);
