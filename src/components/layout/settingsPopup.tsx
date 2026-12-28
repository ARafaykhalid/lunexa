"use client";

import { useState, type ReactNode } from "react";
import { Settings } from "lucide-react";
import { Dialog, DialogTitle, IconButton } from "@/components/ui";
import { usePreferencesStore } from "@/stores/preferences";
import { GitHubSettings } from "./githubSettings";

export function SettingsPopup({
  children,
  legacy = false,
  open,
  onChange,
}: {
  children?: ReactNode;
  legacy?: boolean;
  open?: boolean;
  onChange?: (next: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  const theme = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const change = onChange ?? setShown;
  return (
    <>
      <IconButton
        label="Settings"
        variant="ghost"
        onClick={() => change(true)}
        aria-haspopup="dialog"
      >
        <Settings className="size-4" />
      </IconButton>
      <Dialog
        open={open ?? shown}
        onOpenChange={change}
        className="max-h-[85dvh] overflow-y-auto rounded-3xl p-7 ring-4 ring-surface-raised/50"
      >
        <DialogTitle>Settings</DialogTitle>
        <fieldset>
          <legend className="section-label">Appearance</legend>
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-bg p-1">
            {(["system", "light", "dark"] as const).map((option) => (
              <label
                key={option}
                className="cursor-pointer rounded-full py-2.5 text-center text-dense capitalize text-fg-secondary has-checked:bg-accent-subtle has-checked:text-accent-text focus-within:ring-1 focus-within:ring-accent"
              >
                <input
                  type="radio"
                  name="appearance"
                  className="sr-only"
                  checked={theme === option}
                  onChange={() => setTheme(option)}
                />
                {option}
              </label>
            ))}
          </div>
        </fieldset>
        {legacy && <GitHubSettings />}
        {children}
      </Dialog>
    </>
  );
}
