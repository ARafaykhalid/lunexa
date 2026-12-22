import { z } from "zod";
import { extractSymbols } from "@/lib/indexing/symbols";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { repositorySchema } from "@/schemas/repository";

const kinds = {
  function: ["function", "def", "func", "fn"],
  class: ["class", "struct"],
  type: ["type", "interface", "enum", "trait"],
  variable: ["const", "let"],
  module: ["module"],
} as const;
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  const parameters = new URL(request.url).searchParams;
  const query = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .safeParse(parameters.get("q"));
  const path = z.string().trim().max(200).safeParse(parameters.get("path") ?? "");
  const kind = z
    .enum(["all", "function", "class", "type", "variable", "module"])
    .safeParse(parameters.get("kind") ?? "all");
  if (!/^\d{1,20}$/.test(id) || !query.success || !path.success || !kind.success)
    return Response.json(
      { error: { code: "INVALID_QUERY", message: "Enter a symbol name." } },
      { status: 400 },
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
    const extracted = extractSymbols(
      repo.data.files.filter((file) =>
        file.path.toLowerCase().includes(path.data.toLowerCase()),
      ),
    );
    const needle = query.data.toLowerCase();
    const symbols = extracted.symbols
      .filter(
        (symbol) =>
          symbol.name.toLowerCase().includes(needle) &&
          (kind.data === "all" ||
            (kinds[kind.data] as readonly string[]).includes(symbol.kind)),
      )
      .sort(
        (a, b) =>
          Number(b.name.toLowerCase().startsWith(needle)) -
            Number(a.name.toLowerCase().startsWith(needle)) ||
          a.name.localeCompare(b.name),
      )
      .slice(0, 50);
    return Response.json({ symbols, partial: extracted.partial });
  } catch {
    return Response.json(
      { error: { code: "SYMBOL_ERROR", message: "Could not search symbols." } },
      { status: 500 },
    );
  }
  });
}
