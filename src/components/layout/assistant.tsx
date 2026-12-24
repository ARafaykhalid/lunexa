"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { MarkdownPreview } from "./markdownPreview";
import { MessageSquare, ArrowUp, Plus } from "lucide-react";
import {
  Dialog,
  DialogTitle,
  DialogFooter,
  Input,
  IconButton,
  Button,
  Checkbox,
  Select,
  Textarea,
} from "@/components/ui";
import {
  conversationSchema,
  type Conversation,
} from "@/schemas/ai/conversation";
import { readAssistantStream } from "@/lib/client/assistantStream";
import { isSnapshotStale } from "@/lib/snapshot";
import {
  saveBrowserArtifact,
  deleteBrowserArtifact,
} from "@/lib/browser/repositoryStore";
import {
  BrowserRecoveryError,
  withBrowserMutation,
} from "@/lib/browser/mutationLease";
import type { Answer } from "@/schemas/ai/answer";

const conversationResponse = z.object({ conversation: conversationSchema });
const listResponse = z.object({
  conversations: z.array(
    z.object({ id: z.uuid(), title: z.string(), updatedAt: z.iso.datetime() }),
  ),
});
const errorResponse = z.object({ error: z.object({ message: z.string() }) });
type SessionSummary = z.infer<typeof listResponse>["conversations"][number];

export function Assistant({
  repoId,
  isPrivate,
  snapshotAt,
  snapshotKey,
  onOpen,
  initialReference,
  openFile,
  onSearch,
  browserOwner,
}: {
  repoId: string;
  isPrivate: boolean;
  snapshotAt: string;
  snapshotKey?: string;
  onOpen: (path: string, line: number, endLine?: number) => void;
  onSearch?: () => void;
  openFile?: { path: string; line?: number };
  initialReference?: { path: string; line?: number };
  browserOwner?: string;
}) {
  const [action, setAction] = useState<"rename" | "delete" | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const questionId = useId();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [question, setQuestion] = useState(() =>
    initialReference
      ? `Explain this file${initialReference.line ? ` around line ${initialReference.line}` : ""}.`
      : "",
  );
  const [reference, setReference] = useState<
    Conversation["turns"][number]["reference"]
  >(
    () =>
      initialReference && {
        path: initialReference.path,
        line: initialReference.line,
      },
  );
  const thread = useRef<HTMLDivElement>(null);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [received, setReceived] = useState(0);
  const [preview, setPreview] = useState<Answer["claims"]>([]);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const active = useRef<AbortController | null>(null);
  const stale = Boolean(
    conversation &&
    isSnapshotStale(conversation, { importedAt: snapshotAt, snapshotKey }),
  );
  const ownerHeaders = browserOwner
    ? { "X-Lunexa-Owner": browserOwner }
    : undefined;
  async function refreshSessions(
    signal?: AbortSignal,
    headers: HeadersInit | undefined = ownerHeaders,
  ) {
    const response = await fetch(
      `/api/repositories/${encodeURIComponent(repoId)}/conversations`,
      { signal, headers },
    );
    const parsed = listResponse.safeParse(await response.json());
    if (!response.ok || !parsed.success) throw new Error();
    setSessions(parsed.data.conversations);
  }
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/ai/status", { signal: controller.signal })
      .then((response) => response.json())
      .then((data: unknown) => {
        const parsed = z.object({ configured: z.boolean() }).safeParse(data);
        setConfigured(parsed.success ? parsed.data.configured : false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfigured(false);
      });
    void fetch(
      `/api/repositories/${encodeURIComponent(repoId)}/conversations`,
      {
        signal: controller.signal,
        headers: browserOwner ? { "X-Lunexa-Owner": browserOwner } : undefined,
      },
    )
      .then(async (response) => {
        const parsed = listResponse.safeParse(await response.json());
        if (!response.ok || !parsed.success) throw new Error();
        setSessions(parsed.data.conversations);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load conversations.");
      });
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [repoId, browserOwner]);
  useEffect(() => {
    const node = thread.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [conversation, loading, error]);
  async function selectSession(id: string) {
    setError("");
    if (id === "__new__") {
      setQuestion("");
      setReference(undefined);
      setCopyStatus("");
      setConversation(null);
      return;
    }
    try {
      const response = await fetch(
        `/api/repositories/${encodeURIComponent(repoId)}/conversations/${encodeURIComponent(id)}`,
        { headers: ownerHeaders },
      );
      const parsed = conversationResponse.safeParse(await response.json());
      if (!response.ok || !parsed.success) throw new Error();
      setConversation(parsed.data.conversation);
      setQuestion("");
      setReference(parsed.data.conversation.turns.at(-1)?.reference);
      setCopyStatus("");
    } catch {
      setError("Could not open this conversation.");
    }
  }
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim()) {
      setError("Type a question first.");
      document.getElementById(questionId)?.focus();
      return;
    }
    if (
      !reference &&
      /^explain this file(?: around line \d+)?[.!?]?$/i.test(question.trim())
    ) {
      setError("Attach a file first using Ask in the file viewer.");
      return;
    }
    await generate();
  }
  async function generate(regenerate = false) {
    if (
      active.current ||
      configured !== true ||
      stale ||
      (isPrivate && !consent)
    )
      return;
    const lastTurn = conversation?.turns.at(-1);
    if (
      regenerate &&
      (!conversation || !lastTurn?.turnId || !lastTurn.turnVersion)
    )
      return;
    setError("");
    setLoading(true);
    setStopping(false);
    setReceived(0);
    setPreview([]);
    const controller = new AbortController();
    active.current = controller;
    try {
      await withBrowserMutation(
        browserOwner,
        repoId,
        controller.signal,
        async (leaseHeaders, leaseSignal) => {
          let session = conversation;
          if (!session) {
            const created = await fetch(
              `/api/repositories/${encodeURIComponent(repoId)}/conversations`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...leaseHeaders,
                },
                body: JSON.stringify({
                  title: reference
                    ? reference.path.slice(-100)
                    : question.trim().slice(0, 100),
                }),
                signal: leaseSignal,
              },
            );
            const data: unknown = await created.json();
            if (!created.ok) {
              setError(
                errorResponse.safeParse(data).data?.error.message ??
                  "Could not create the conversation.",
              );
              return;
            }
            const parsed = conversationResponse.safeParse(data);
            if (!parsed.success || parsed.data.conversation.repoId !== repoId)
              throw new Error();
            session = parsed.data.conversation;
            if (browserOwner) {
              try {
                await saveBrowserArtifact(browserOwner, {
                  kind: "conversation",
                  value: session,
                });
              } catch {
                throw new Error(
                  "Could not save this conversation in browser storage. Free space and try again.",
                );
              }
            }
            setConversation(session);
            await refreshSessions(leaseSignal, leaseHeaders);
          }
          const response = await fetch(
            `/api/repositories/${encodeURIComponent(repoId)}/ask`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "text/event-stream",
                ...leaseHeaders,
              },
              body: JSON.stringify(
                regenerate
                  ? {
                      operation: "regenerate",
                      sessionId: session.id,
                      expectedLastTurnId: lastTurn!.turnId,
                      expectedLastTurnVersion: lastTurn!.turnVersion,
                      consent,
                    }
                  : {
                      question: question.trim(),
                      consent,
                      sessionId: session.id,
                      reference,
                    },
              ),
              signal: leaseSignal,
            },
          );
          await readAssistantStream(
            response,
            setReceived,
            (claim) => {
              if (!controller.signal.aborted)
                setPreview((items) => [...items, claim]);
            },
            () => {
              if (!controller.signal.aborted) setPreview([]);
            },
          );
          const reloaded = await fetch(
            `/api/repositories/${encodeURIComponent(repoId)}/conversations/${encodeURIComponent(session.id)}`,
            { signal: leaseSignal, headers: leaseHeaders },
          );
          const updated = conversationResponse.safeParse(await reloaded.json());
          if (
            !reloaded.ok ||
            !updated.success ||
            updated.data.conversation.repoId !== repoId ||
            updated.data.conversation.id !== session.id
          )
            throw new Error();
          setPreview([]);
          if (browserOwner) {
            try {
              await saveBrowserArtifact(browserOwner, {
                kind: "conversation",
                value: updated.data.conversation,
              });
            } catch {
              throw new Error(
                "The answer could not be saved in browser storage. Copy it before leaving this page.",
              );
            }
          }
          setConversation(updated.data.conversation);
          if (!regenerate) {
            setQuestion("");
          }
          await refreshSessions(leaseSignal, leaseHeaders);
        },
      );
    } catch (error) {
      if (!controller.signal.aborted || error instanceof BrowserRecoveryError)
        setError(
          error instanceof Error
            ? error.message
            : "The assistant could not answer. Try again.",
        );
    } finally {
      if (active.current === controller) {
        setPreview([]);
        active.current = null;
        setLoading(false);
        setStopping(false);
      }
    }
  }
  function stop() {
    active.current?.abort();
    setPreview([]);
    setStopping(true);
  }
  async function copyAnswer(turn: Conversation["turns"][number]) {
    const text = [
      ...turn.answer.claims.map(
        (claim) =>
          `${claim.text}\n${claim.citations.map((citation) => `${citation.path}:${citation.startLine}${citation.endLine !== citation.startLine ? `-${citation.endLine}` : ""}`).join(", ")}`,
      ),
      turn.answer.uncertainty,
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Answer copied.");
    } catch {
      setCopyStatus("Could not copy the answer. Select the text to copy it.");
    }
  }
  async function rename() {
    if (!conversation) return;
    const title = newTitle.trim();
    if (!title) return;
    try {
      await withBrowserMutation(
        browserOwner,
        repoId,
        undefined,
        async (leaseHeaders, leaseSignal) => {
          const response = await fetch(
            `/api/repositories/${encodeURIComponent(repoId)}/conversations/${encodeURIComponent(conversation.id)}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json", ...leaseHeaders },
              body: JSON.stringify({ title: title.slice(0, 100) }),
              signal: leaseSignal,
            },
          );
          const parsed = conversationResponse.safeParse(await response.json());
          if (
            !response.ok ||
            !parsed.success ||
            parsed.data.conversation.repoId !== repoId ||
            parsed.data.conversation.id !== conversation.id
          )
            throw new Error();
          if (browserOwner)
            await saveBrowserArtifact(browserOwner, {
              kind: "conversation",
              value: parsed.data.conversation,
            });
          setConversation(parsed.data.conversation);
        },
      );
      await refreshSessions();
    } catch (error) {
      setError(
        error instanceof Error && browserOwner
          ? error.message
          : "Could not save the renamed conversation. Check browser storage and try again.",
      );
    }
  }
  async function remove() {
    if (!conversation) return;
    try {
      await withBrowserMutation(
        browserOwner,
        repoId,
        undefined,
        async (leaseHeaders, leaseSignal) => {
          const response = await fetch(
            `/api/repositories/${encodeURIComponent(repoId)}/conversations/${encodeURIComponent(conversation.id)}`,
            { method: "DELETE", headers: leaseHeaders, signal: leaseSignal },
          );
          if (!response.ok) throw new Error();
          if (browserOwner)
            await deleteBrowserArtifact(
              browserOwner,
              repoId,
              "conversation",
              conversation.id,
            );
          setReference(undefined);
          setConversation(null);
        },
      );
      await refreshSessions();
    } catch (error) {
      setError(
        error instanceof Error && browserOwner
          ? error.message
          : "Could not delete this conversation from storage. Try again.",
      );
    }
  }
  return (
    <section
      aria-label="Repository assistant"
      className="flex h-full min-h-0 flex-col bg-surface"
    >
      <div className="max-h-[34%] shrink-0 overflow-auto px-3 pb-2">
        <h2 className="sr-only">Ask about this repository</h2>
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <Select
              aria-label="Conversation"
              value={conversation?.id ?? "__new__"}
              onValueChange={(value) => void selectSession(value)}
              disabled={loading}
              options={[
                { value: "__new__", label: "New conversation" },
                ...sessions.map((session) => ({
                  value: session.id,
                  label: session.title,
                })),
              ]}
            />
          </div>
          <IconButton
            label="New chat"
            title="New chat"
            variant="ghost"
            disabled={loading}
            onClick={() => void selectSession("__new__")}
          >
            <Plus className="size-4" />
          </IconButton>
        </div>
        {conversation && (
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="ghost"
              disabled={loading}
              onClick={() => {
                setNewTitle(conversation.title);
                setAction("rename");
              }}
            >
              Rename
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={loading}
              onClick={() => setAction("delete")}
            >
              Delete
            </Button>
          </div>
        )}
        {conversation && (
          <Dialog
            open={!!action}
            onOpenChange={(open) => {
              if (!open) setAction(null);
            }}
            className="rounded-2xl"
          >
            <DialogTitle>
              {action === "rename"
                ? "Rename conversation"
                : "Delete conversation?"}
            </DialogTitle>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (action === "rename") void rename();
                else if (action === "delete") void remove();
                setAction(null);
              }}
            >
              {action === "rename" ? (
                <Input
                  aria-label="Conversation title"
                  maxLength={100}
                  required
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                />
              ) : (
                <p className="break-words">{conversation.title}</p>
              )}
              <DialogFooter>
                <Button onClick={() => setAction(null)}>Cancel</Button>
                <Button
                  variant={action === "rename" ? "primary" : "danger"}
                  type="submit"
                  disabled={action === "rename" && !newTitle.trim()}
                >
                  {action === "rename" ? "Save" : "Delete"}
                </Button>
              </DialogFooter>
            </form>
          </Dialog>
        )}
        {stale && (
          <p role="status" className="mt-2 text-xs leading-5 text-warning">
            The repository snapshot changed. Start a new conversation; older
            references may no longer match.
          </p>
        )}
        {configured === false && (
          <p role="status" className="mt-3 text-dense text-warning">
            Assistant unavailable · Gemini is not configured.
          </p>
        )}
      </div>
      <div ref={thread} className="min-h-0 flex-1 overflow-auto px-4 py-3">
        {configured === false && !conversation?.turns.length && onSearch && (
          <div className="grid min-h-full content-center gap-3">
            <h3 className="text-lg font-semibold">Explore without AI</h3>
            <p className="text-dense text-fg-secondary">
              Find exact text, functions and classes in this snapshot.
            </p>
            <Button onClick={onSearch}>Search source</Button>
          </div>
        )}
        {configured === true &&
          !conversation?.turns.length &&
          !loading &&
          !error && (
            <div className="grid min-h-full content-center gap-2 py-3">
              <MessageSquare
                className="mb-1 size-6 text-accent-text"
                aria-hidden
              />
              <h3 className="mb-2 text-lg font-semibold tracking-tight">
                Explore the code
              </h3>
              {[
                "Where does the app start?",
                "How do the main modules connect?",
                "What should I read first?",
              ].map((prompt) => (
                <Button
                  key={prompt}
                  variant="outline"
                  disabled={configured !== true}
                  className="h-auto justify-start whitespace-normal rounded-xl px-3 py-2.5 text-left"
                  onClick={() => {
                    setQuestion(prompt);
                    document.getElementById(questionId)?.focus();
                  }}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          )}
        {copyStatus && (
          <p role="status" className="mb-3 text-xs text-fg-secondary">
            {copyStatus}
          </p>
        )}
        {error && (
          <p role="alert" className="text-dense text-danger">
            {error}
          </p>
        )}
        {loading && (
          <p role="status" className="text-dense text-fg-secondary">
            {received > 0
              ? `Receiving response (${received} characters). Checking references…`
              : "Finding source and preparing an answer…"}
          </p>
        )}
        {loading && preview.length > 0 && (
          <div aria-live="polite" className="mt-4 space-y-3 pt-2">
            <p className="text-xs text-fg-muted">
              Source-checked preview; the final answer may change.
            </p>
            {preview.map((claim, index) => (
              <div key={index}>
                <MarkdownPreview markdown={claim.text} />
                <div className="mt-2 flex flex-wrap gap-2">
                  {claim.citations.map((citation, i) => (
                    <Button
                      variant="link"
                      key={i}
                      onClick={() =>
                        onOpen(
                          citation.path,
                          citation.startLine,
                          citation.endLine,
                        )
                      }
                      className="max-w-full whitespace-normal break-all text-left font-mono text-xs text-accent-text hover:underline"
                    >
                      {citation.path}:{citation.startLine}
                      {citation.endLine !== citation.startLine
                        ? `-${citation.endLine}`
                        : ""}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {conversation && conversation.turns.length > 0 && (
          <div aria-live="polite" className="space-y-5">
            <p className="text-xs leading-5 text-fg-muted">
              AI-generated · verify answers in source.
            </p>
            {conversation.turns.map((turn, turnIndex) => (
              <div key={turnIndex} className="space-y-3 pt-2">
                <p className="ml-auto w-fit max-w-[95%] rounded-2xl rounded-br-sm bg-accent-subtle px-3 py-2 text-dense font-medium whitespace-pre-wrap text-fg">
                  {turn.question}
                </p>
                {turn.answer.claims.map((claim, index) => (
                  <div key={index}>
                    <MarkdownPreview markdown={claim.text} />
                    <div className="mt-2 flex flex-wrap gap-2">
                      {claim.citations.map((citation, i) =>
                        stale ? (
                          <span
                            key={i}
                            className="break-all font-mono text-xs text-fg-muted"
                          >
                            {citation.path}:{citation.startLine}
                          </span>
                        ) : (
                          <Button
                            variant="link"
                            key={i}
                            onClick={() =>
                              onOpen(
                                citation.path,
                                citation.startLine,
                                citation.endLine,
                              )
                            }
                            className="max-w-full whitespace-normal break-all text-left font-mono text-xs text-accent-text hover:underline"
                          >
                            {citation.path}:{citation.startLine}
                            {citation.endLine !== citation.startLine &&
                              `-${citation.endLine}`}
                          </Button>
                        ),
                      )}
                    </div>
                  </div>
                ))}
                {turn.answer.uncertainty && (
                  <p className="text-dense leading-5 text-fg-secondary">
                    {turn.answer.uncertainty}
                  </p>
                )}
                {turn.answer.discardedCitations > 0 && (
                  <p className="text-xs text-warning">
                    {turn.answer.discardedCitations} source references could not
                    be verified and were removed.
                  </p>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void copyAnswer(turn)}
                >
                  Copy answer
                </Button>
                {turnIndex === conversation.turns.length - 1 &&
                  turn.turnId &&
                  turn.turnVersion && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={
                        loading ||
                        configured !== true ||
                        stale ||
                        (isPrivate && !consent)
                      }
                      onClick={() => void generate(true)}
                    >
                      Regenerate answer
                    </Button>
                  )}
                {turnIndex === conversation.turns.length - 1 &&
                  !loading &&
                  !stale && (
                    <div className="space-y-2">
                      <p className="text-xs text-fg-muted">
                        Try asking · general prompt starters
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          "Explain your previous answer in simpler terms.",
                          "What should I inspect next to verify your previous answer?",
                        ].map((prompt) => (
                          <Button
                            key={prompt}
                            size="sm"
                            variant="outline"
                            className="h-auto max-w-full whitespace-normal text-left"
                            onClick={() => {
                              setQuestion(prompt);
                              document.getElementById(questionId)?.focus();
                            }}
                          >
                            {prompt}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            ))}
          </div>
        )}
      </div>
      {configured !== false && (
        <form
          onSubmit={ask}
          className="mx-3 mb-3 max-h-[52%] shrink-0 space-y-2 overflow-auto rounded-2xl bg-bg p-3 ring-1 ring-border"
        >
          {!reference && openFile && (
            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              className="max-w-full text-xs"
              onClick={() => {
                setReference(openFile);
                setError("");
              }}
            >
              <span className="truncate">Attach {openFile.path}</span>
            </Button>
          )}
          {reference && (
            <div className="flex items-center gap-2 text-xs text-fg-secondary">
              <span className="min-w-0 flex-1 break-all">
                Context: {reference.path}
                {reference.line ? `:${reference.line}` : ""}
                {reference.endLine ? `-${reference.endLine}` : ""}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={loading}
                onClick={() => setReference(undefined)}
              >
                Remove
              </Button>
            </div>
          )}
          <label htmlFor={questionId} className="sr-only">
            Question about this repository
          </label>
          <Textarea
            id={questionId}
            rows={3}
            readOnly={loading}
            className="min-h-16 resize-none border-transparent bg-transparent p-1 leading-5"
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              setError("");
            }}
            maxLength={2000}
            placeholder="Ask about this repository…"
            required
          />
          {isPrivate && (
            <Checkbox
              checked={consent}
              onCheckedChange={(checked) => setConsent(checked === true)}
              label="I consent to sending relevant private repository source to Gemini for this question."
            />
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto font-mono text-xs text-fg-muted">
              {question.length}/2000
            </span>
            <Button
              type="submit"
              variant="primary"
              disabled={configured !== true || stale || (isPrivate && !consent)}
              loading={loading}
            >
              <ArrowUp aria-hidden className="size-4" /> Ask
            </Button>
            {loading && (
              <Button onClick={stop} disabled={stopping}>
                {stopping ? "Stopping…" : "Stop"}
              </Button>
            )}
          </div>
          <p className="text-xs leading-4 text-fg-muted">
            Gemini receives questions and source excerpts.
          </p>
        </form>
      )}
    </section>
  );
}
