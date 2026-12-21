"use client";

import { useEffect } from "react";
import { usePreferencesStore, type Theme } from "@/stores/preferences";

/** The class on <html> that switches the palette. Dark is the document default. */
export function resolvedThemeClass(theme: Theme): "" | "light" {
  if (theme === "system") {
    return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "";
  }
  return theme === "light" ? "light" : "";
}

/**
 * Keeps <html> in step with the chosen theme, including a `system` choice
 * that follows the OS. The inline script in the root layout applies the
 * persisted choice before first paint; this takes over after hydration.
 */
export function useTheme(): void {
  const theme = usePreferencesStore((state) => state.theme);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      root.classList.toggle("light", resolvedThemeClass(theme) === "light");
      root.dataset.theme = theme;
    };
    apply();
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
}
