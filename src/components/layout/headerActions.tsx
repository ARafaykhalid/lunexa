"use client";

import Image from "next/image";
import { Sun, Moon } from "lucide-react";
import { IconButton, buttonClasses } from "@/components/ui";
import { usePreferencesStore } from "@/stores/preferences";

export function HeaderActions({ repository }: { repository?: string }) {
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const path = repository?.split("/").map(encodeURIComponent).join("/") ?? "";
  return (
    <>
      {path && (
        <a
          href={`https://github.com/${path}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Open repository on GitHub"
          title="Open repository on GitHub"
          className={buttonClasses(
            "ghost",
            "md",
            false,
            "rounded-full px-2 sm:px-3",
          )}
        >
          <Image
            alt=""
            src="/stack/github.svg"
            unoptimized
            width={18}
            height={18}
            className="invert [.light_&]:invert-0"
          />
          <span className="hidden sm:inline">GitHub</span>
        </a>
      )}
      <IconButton
        label="Switch color theme"
        title="Switch light and dark mode"
        variant="ghost"
        onClick={() =>
          setTheme(
            document.documentElement.classList.contains("light")
              ? "dark"
              : "light",
          )
        }
      >
        <Sun className="size-4 [.light_&]:hidden" />
        <Moon className="hidden size-4 [.light_&]:block" />
      </IconButton>
    </>
  );
}
