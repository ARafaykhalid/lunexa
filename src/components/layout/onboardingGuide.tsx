"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { MarkdownPreview } from "./markdownPreview";
import {
  BookOpen,
  Terminal,
  Folder,
  Network,
  Settings,
  Package,
} from "lucide-react";
import { Button } from "@/components/ui";

export function OnboardingGuide({
  repoId,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
}) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/repositories/${encodeURIComponent(repoId)}/guide`, {
      signal: controller.signal,
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
    })
      .then(async (response) => {
        const data = z
          .object({ markdown: z.string() })
          .safeParse(await response.json());
        if (!response.ok || !data.success) throw new Error();
        setMarkdown(data.data.markdown);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not generate the guide.");
      });
    return () => controller.abort();
  }, [repoId, browserOwner]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown ?? "");
      setMessage("Copied to clipboard.");
    } catch {
      setMessage("Could not copy. Select the guide text and copy it manually.");
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([markdown ?? ""], { type: "text/markdown;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "onboarding.md";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="mx-auto h-full max-w-4xl overflow-auto px-5 py-7 lg:px-9 lg:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="display-title">Onboarding guide</h1>
        </div>
        <div className="flex gap-2">
          <Button size="sm" disabled={!markdown} onClick={() => void copy()}>
            Copy
          </Button>
          <Button size="sm" disabled={!markdown} onClick={download}>
            Download .md
          </Button>
        </div>
      </div>
      {message && (
        <p role="status" className="mt-4 text-dense text-fg-secondary">
          {message}
        </p>
      )}
      {markdown ? (
        <div className="mt-6 space-y-6">
          {markdown
            .split(/^## /m)
            .slice(1)
            .map((part, index) => {
              const [title, ...body] = part.split("\n");
              const Icon = /script|command|workflow/i.test(title!)
                ? Terminal
                : /install|prerequisite/i.test(title!)
                  ? Package
                  : /file|repository/i.test(title!)
                    ? Folder
                    : /architecture/i.test(title!)
                      ? Network
                      : /environment/i.test(title!)
                        ? Settings
                        : BookOpen;
              return (
                <section
                  key={index}
                  className="border-t border-border-subtle pt-5"
                >
                  <h2 className="flex items-center gap-3 text-base font-semibold">
                    <Icon
                      aria-hidden
                      className="size-8 rounded-xl bg-accent-subtle p-2 text-accent-text"
                    />
                    {title}
                  </h2>
                  <MarkdownPreview
                    markdown={body.join("\n").replaceAll(" — ", " - ")}
                  />
                </section>
              );
            })}
        </div>
      ) : (
        !message && (
          <p role="status" className="mt-6 text-dense text-fg-secondary">
            Preparing guide…
          </p>
        )
      )}
    </div>
  );
}
