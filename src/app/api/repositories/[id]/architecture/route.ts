import { findCycles } from "@/lib/analysis/cycles";
import { buildImportGraph } from "@/lib/analysis/importGraph";
import { withRepositoryRead } from "@/lib/storage/repositoryRequest";
import { repositorySchema } from "@/schemas/repository";
import { buildApiRelationships } from "@/lib/analysis/apiRelationships";
import { buildPackageRelationships } from "@/lib/analysis/packageRelationships";
import { buildComponentRelationships } from "@/lib/analysis/componentRelationships";
import { buildPrismaRelationships } from "@/lib/analysis/prismaRelationships";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return withRepositoryRead(request, async (storage) => {
  const { id } = await params;
  if (!/^\d{1,20}$/.test(id))
    return Response.json(
      { error: { code: "INVALID_ID", message: "Invalid repository ID." } },
      { status: 400 },
    );
  try {
    const raw = await storage.get<unknown>("repos", id);
    if (raw === null)
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Repository not found." } },
        { status: 404 },
      );
    const parsed = repositorySchema.safeParse(raw);
    if (!parsed.success) throw new Error();
    const graph = buildImportGraph(parsed.data.files);
    return Response.json({
      graph: { ...graph, apiCalls: buildApiRelationships(parsed.data.files), externalPackages: buildPackageRelationships(parsed.data.files), components: buildComponentRelationships(parsed.data.files), database: buildPrismaRelationships(parsed.data.files), cycles: findCycles(graph.nodes, graph.edges) },
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "GRAPH_ERROR",
          message: "Could not build the import graph.",
        },
      },
      { status: 500 },
    );
  }
  });
}
