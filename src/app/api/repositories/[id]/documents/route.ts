import { randomUUID } from "node:crypto";
import { z } from "zod";
import { acquireConversationLock } from "@/lib/conversations/locks";
import { sameOrigin } from "@/lib/security/origin";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { isSnapshotStale } from "@/lib/snapshot";
import { savedAnswerSchema } from "@/schemas/ai/conversation";
import { documentSchema, documentScope, documentSymbolName } from "@/schemas/ai/document";
import { repositorySchema } from "@/schemas/repository";
import { POST as ask } from "../ask/route";
import { isApiRoutePath } from "@/lib/analysis/apiRoute";
import { exclusionReason } from "@/lib/indexing/exclusions";
import { extractSymbols } from "@/lib/indexing/symbols";
const idSchema = z.string().regex(/^\d{1,20}$/);
const inputSchema = z
  .object({
    scope: documentScope,
    path: z.string().trim().max(500).optional(),
    symbol: documentSymbolName.optional(),
    consent: z.boolean(),
  })
  .strict()
  .refine((input) => !["file", "endpoint", "symbol"].includes(input.scope) || Boolean(input.path), {
    message: "Enter a file, module, or endpoint path.",
  }).refine((input) => input.scope !== "symbol" || Boolean(input.symbol), { message: "Enter a function or class name." });
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  if (!idSchema.safeParse(id).success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  try {
    const rawRepo = await storage.get<unknown>("repos", id);
    if (rawRepo === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(rawRepo);
    if (!repo.success) throw new Error();
    const ids = await storage.list(`repos/${id}/documents`);
    const records = await Promise.all(
      ids.map((documentId) =>
        storage.get<unknown>(`repos/${id}/documents`, documentId),
      ),
    );
    const documents = records
      .flatMap((record) => {
        const parsed = documentSchema.safeParse(record);
        return parsed.success && parsed.data.repoId === id
          ? [
              {
                id: parsed.data.id,
                scope: parsed.data.scope,
                path: parsed.data.path,
                symbol: parsed.data.symbol,
                createdAt: parsed.data.createdAt,
                stale: isSnapshotStale(parsed.data, repo.data),
              },
            ]
          : [];
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return Response.json({ documents });
  } catch {
    return Response.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message: "Could not load saved documents.",
        },
      },
      { status: 500 },
    );
  }
  });
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage, scope) => {
  if (!sameOrigin(request))
    return Response.json(
      {
        error: {
          code: "INVALID_ORIGIN",
          message: "Request origin is not allowed.",
        },
      },
      { status: 403 },
    );
  const { id } = await params;
  if (!idSchema.safeParse(id).success)
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message: "Choose a documentation scope.",
        },
      },
      { status: 400 },
    );
  }
  const input = inputSchema.safeParse(body);
  if (!input.success)
    return Response.json(
      {
        error: {
          code: "INVALID_BODY",
          message:
            "Choose a scope and enter a file or module path when needed.",
        },
      },
      { status: 400 },
    );
  const release = acquireConversationLock(id, scope);
  if (!release)
    return Response.json(
      {
        error: {
          code: "BUSY",
          message: "Another repository action is in progress.",
        },
      },
      { status: 409 },
    );
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const repo = repositorySchema.safeParse(raw);
    if (!repo.success) throw new Error();
    const path = ["endpoint", "symbol"].includes(input.data.scope) ? input.data.path : input.data.path?.replace(/\/$/, "");
    let symbolRange: { line: number; endLine: number } | undefined;
    if (input.data.scope === "symbol") {
      const candidates = repo.data.files.filter((file) => file.path === path && file.content !== undefined && !file.excluded && exclusionReason(file.path, file.size) === null && Buffer.byteLength(file.content, "utf8") <= 512 * 1024 && !file.content.includes("\0"));
      if (candidates.length !== 1) return Response.json({ error: { code: "NOT_FOUND", message: "Enter the exact path of one readable source file." } }, { status: 404 });
      const file = candidates[0]!;
      const extracted = extractSymbols([file]);
      if (extracted.partial) return Response.json({ error: { code: "SYMBOLS_LIMIT", message: "The file has too many symbols to resolve safely." } }, { status: 422 });
      const matches = extracted.symbols.filter((symbol) => symbol.name === input.data.symbol && ["function", "class", "def", "func", "fn"].includes(symbol.kind));
      if (matches.length > 1) return Response.json({ error: { code: "AMBIGUOUS_SYMBOL", message: "More than one function or class has that name in this file." } }, { status: 409 });
      if (!matches.length) return Response.json({ error: { code: "NOT_FOUND", message: "No matching function or class was found in that file." } }, { status: 404 });
      const line = matches[0]!.line;
      const next = extracted.symbols.find((symbol) => symbol.line > line)?.line;
      symbolRange = { line, endLine: Math.min(file.content!.split(/\r?\n/).length, line + 44, next === undefined ? Infinity : next - 1) };
    }
    if (input.data.scope === "endpoint" && (!path || !isApiRoutePath(path) || !repo.data.files.some((file) => file.path === path && file.content !== undefined && !file.excluded && exclusionReason(file.path, file.size) === null)))
      return Response.json({ error: { code: "NOT_FOUND", message: "Enter the exact path of a readable API route file." } }, { status: 404 });
    if (
      input.data.scope === "file" &&
      !repo.data.files.some(
        (file) =>
          file.content !== undefined &&
          (file.path === path || file.path.startsWith(`${path}/`)),
      )
    )
      return Response.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "No readable file or module matches that path.",
          },
        },
        { status: 404 },
      );
    const descriptions = {
      repository:
        "Using the README and package.json, describe the repository purpose and main components",
      installation:
        "Using README, package.json and environment examples, describe installation setup and scripts",
      architecture:
        "Using README, source entry points and imports, describe architecture and component relationships",
      file: `Describe the purpose and behavior of the file or module at ${path}`,
      endpoint: `Describe the API endpoint implemented by ${path}, including only behavior supported by that route source`,
      symbol: `Describe the function or class ${input.data.symbol} in ${path}, including only behavior supported by its selected source range`,
    };
    const inner = new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(request.headers.has("x-lunexa-owner") ? { "X-Lunexa-Owner": request.headers.get("x-lunexa-owner")! } : {}), ...(request.headers.has("x-lunexa-restore") ? { "X-Lunexa-Restore": request.headers.get("x-lunexa-restore")! } : {}) },
      body: JSON.stringify({
        question: `${descriptions[input.data.scope]}. Use concise documentation and cite all claims.`,
        consent: input.data.consent,
        ...(input.data.scope === "endpoint" ? { reference: { path } } : input.data.scope === "symbol" ? { reference: { path, ...symbolRange } } : {}),
      }),
      signal: request.signal,
    });
    const response = await ask(inner, { params: Promise.resolve({ id }) });
    if (!response.ok) return response;
    const result = z
      .object({ answer: savedAnswerSchema })
      .safeParse(await response.json());
    request.signal.throwIfAborted();
    if (!result.success) throw new Error();
    if (input.data.scope === "endpoint" && !result.data.answer.claims.some((claim) => claim.citations.some((citation) => citation.path === path)))
      return Response.json({ error: { code: "INSUFFICIENT_EVIDENCE", message: "The draft did not cite the selected API route. Try again." } }, { status: 422 });
    if (input.data.scope === "symbol" && symbolRange && !result.data.answer.claims.some((claim) => claim.citations.some((citation) => citation.path === path && citation.endLine >= citation.startLine && citation.startLine <= symbolRange!.endLine && citation.endLine >= symbolRange!.line)))
      return Response.json({ error: { code: "INSUFFICIENT_EVIDENCE", message: "The draft did not cite the selected symbol range. Try again." } }, { status: 422 });
    const document = documentSchema.parse({
      id: randomUUID(),
      repoId: id,
      snapshotAt: repo.data.importedAt,
      snapshotKey: repo.data.snapshotKey,
      createdAt: new Date().toISOString(),
      scope: input.data.scope,
      ...(["file", "endpoint", "symbol"].includes(input.data.scope) ? { path } : {}),
      ...(input.data.scope === "symbol" ? { symbol: input.data.symbol } : {}),
      answer: result.data.answer,
    });
    await storage.put(`repos/${id}/documents`, document.id, document);
    return Response.json({ document, stale: false }, { status: 201 });
  } catch {
    return Response.json(
      {
        error: {
          code: "AI_ERROR",
          message: "Could not generate documentation.",
        },
      },
      { status: 500 },
    );
  } finally {
    release();
  }
  });
}
