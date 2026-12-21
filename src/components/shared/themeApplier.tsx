"use client";

import { useTheme } from "@/hooks/useTheme";

/** Renders nothing; keeps <html> in step with the chosen theme. */
export function ThemeApplier() {
  useTheme();
  return null;
}
