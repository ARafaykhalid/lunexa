"use client";

import { Button } from "@/components/ui";
import { Activity } from "lucide-react";
import { ReferenceDialog } from "./referenceDialog";

import { useEffect, useState } from "react";
import { z } from "zod";
import { DependencyCheck } from "./dependencyCheck";

const reportSchema = z.object({
  report: z.object({
    score: z.number().nullable(),
    files: z.number(),
    truncated: z.boolean(),
    checksPartial: z.boolean(),
    findings: z.array(
      z.object({
        path: z.string(),
        line: z.number(),
        title: z.string(),
        description: z.string(),
        severity: z.enum(["high", "medium", "low"]),
        confidence: z.enum(["high", "medium", "low"]),
        suggestion: z.string(),
        related: z.object({ path: z.string(), line: z.number() }).optional(),
      }),
    ),
  }),
});
type Report = z.infer<typeof reportSchema>["report"];
export function CodeHealth({
  repoId,
  onOpen,
  browserOwner,
}: {
  repoId: string;
  browserOwner?: string;
  onOpen: (path: string, line: number) => void;
}) {
  const [level, setLevel] = useState("all");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/repositories/${encodeURIComponent(repoId)}/health`, {
      signal: controller.signal,
      headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
    })
      .then(async (response) => {
        const parsed = reportSchema.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setReport(parsed.data.report);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load the health report.");
      });
    return () => controller.abort();
  }, [repoId, browserOwner]);
  return (
    <div className="mx-auto h-full max-w-4xl overflow-auto px-5 py-7 lg:px-9 lg:py-10">
      <h1 className="display-title">Code health</h1>
      <p className="mt-2 max-w-2xl text-dense leading-5 text-fg-secondary">
        Heuristic checks · review findings in source.
      </p>
      {error && (
        <p role="alert" className="mt-6 text-dense text-danger">
          {error}
        </p>
      )}
      {!report && !error && (
        <p role="status" className="mt-6 text-dense text-fg-secondary">
          Checking source files…
        </p>
      )}
      {report && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-bg p-5">
            <Activity aria-hidden className="size-6 text-accent-text" />
            <span className="text-3xl font-semibold tabular-nums">
              {report.score === null ? "N/A" : report.score}
            </span>
            <span className="text-dense text-fg-secondary">
              / 100 · {report.files} source files
            </span>
          </div>
          <ReferenceDialog title="Scoring method">
            <p className="mt-2 leading-5">
              Findings are weighted by severity (high 4, medium 2, low 1) and
              confidence (high 1, medium 0.6, low 0.3). A file scores 100 × (1 −
              min(1, weighted points ÷ (50 × max(thousands of lines, 0.1)))).
              The repository score is the line-weighted mean. This is not a
              security audit or a measure of overall quality.
            </p>
          </ReferenceDialog>
          <section className="mt-8">
            <h2 className="text-base font-semibold">Findings</h2>
            {report.findings.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {["all", "high", "medium", "low"].map((key) => {
                  const count =
                    key === "all"
                      ? report.findings.length
                      : report.findings.filter((f) => f.severity === key)
                          .length;
                  return (
                    <Button
                      key={key}
                      size="sm"
                      variant={level === key ? "secondary" : "ghost"}
                      className="rounded-full capitalize"
                      disabled={!count}
                      aria-pressed={level === key}
                      onClick={() => setLevel(key)}
                    >
                      {key} {count}
                    </Button>
                  );
                })}
              </div>
            )}
            {report.findings.length === 0 ? (
              <p className="mt-3 text-dense text-fg-secondary">
                No findings in these checks.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
                {report.findings
                  .filter((f) => level === "all" || f.severity === level)
                  .map((finding, index) => (
                    <li
                      key={`${finding.path}:${finding.line}:${index}`}
                      className="py-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-dense font-medium">
                          {finding.title}
                        </h3>
                        <span
                          className={
                            finding.severity === "high"
                              ? "text-xs text-danger"
                              : finding.severity === "medium"
                                ? "text-xs text-warning"
                                : "text-xs text-fg-secondary"
                          }
                        >
                          {finding.severity} severity · {finding.confidence}{" "}
                          confidence
                        </span>
                      </div>
                      <p className="mt-1 text-dense leading-5 text-fg-secondary">
                        {finding.description}
                      </p>
                      <p className="mt-2 text-xs leading-5 text-fg-muted">
                        {finding.suggestion}
                      </p>
                      <Button
                        variant="link"
                        onClick={() => onOpen(finding.path, finding.line)}
                        className="mt-2 whitespace-normal break-all text-left font-mono text-xs text-accent-text hover:underline"
                      >
                        {finding.path}:{finding.line}
                      </Button>
                      {finding.related && (
                        <Button
                          variant="link"
                          onClick={() => {
                            if (finding.related)
                              onOpen(
                                finding.related.path,
                                finding.related.line,
                              );
                          }}
                          className="ml-3 whitespace-normal break-all text-left font-mono text-xs text-accent-text hover:underline"
                        >
                          Compare: {finding.related.path}:{finding.related.line}
                        </Button>
                      )}
                    </li>
                  ))}
              </ul>
            )}
            {report.checksPartial && (
              <p className="mt-3 text-xs text-warning">
                Duplicate detection reached its scan limit; some blocks were not
                checked.
              </p>
            )}
            {report.truncated && (
              <p className="mt-3 text-xs text-warning">
                Showing the first 1,000 findings.
              </p>
            )}
          </section>
          <DependencyCheck
            repoId={repoId}
            browserOwner={browserOwner}
            onOpen={onOpen}
          />
        </>
      )}
    </div>
  );
}
