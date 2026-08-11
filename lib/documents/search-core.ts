import type { EmbeddingProvider } from "@/lib/embeddings/types";
import type { SearchSimilarChunksResult } from "@/lib/documents/search";

export type MatchDocumentChunksRow = {
  chunk_id: string;
  document_id: string;
  content: string;
  metadata: Record<string, unknown> | null;
  similarity: number;
};

export type MatchDocumentChunksRpcParams = {
  p_workspace_id: string;
  p_query_embedding: string;
  p_match_count: number;
  p_similarity_threshold: number | null;
};

export type BuildSearchResultsInput = {
  requestedWorkspaceId: string;
  currentWorkspaceId: string;
  query: string;
  limit?: number;
  similarityThreshold?: number;
  provider: EmbeddingProvider;
  runMatchQuery: (params: MatchDocumentChunksRpcParams) => Promise<MatchDocumentChunksRow[]>;
  loadDocumentNames: (workspaceId: string, documentIds: string[]) => Promise<Map<string, string>>;
};

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 20;

function clampLimit(limit?: number): number {
  return Math.min(Math.max(limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
}

export function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

export function buildMatchChunksRpcParams(
  workspaceId: string,
  queryEmbedding: number[],
  limit?: number,
  similarityThreshold?: number,
): MatchDocumentChunksRpcParams {
  return {
    p_workspace_id: workspaceId,
    p_query_embedding: toVectorLiteral(queryEmbedding),
    p_match_count: clampLimit(limit),
    p_similarity_threshold: typeof similarityThreshold === "number" ? similarityThreshold : null,
  };
}

export function mapMatchRowsToSearchResults(
  rows: MatchDocumentChunksRow[],
  documentNameById: Map<string, string>,
  limit: number,
  similarityThreshold?: number,
): SearchSimilarChunksResult[] {
  const threshold = typeof similarityThreshold === "number" ? similarityThreshold : -1;

  return rows
    .filter((row) => typeof row.similarity === "number")
    .filter((row) => row.similarity >= threshold)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit)
    .map((row) => ({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      documentName: documentNameById.get(row.document_id) ?? "Unknown document",
      similarity: row.similarity,
      content: row.content,
      metadata: row.metadata,
    }));
}

// Core search flow used by the Supabase-backed service and unit tests.
export async function buildSearchResults(
  input: BuildSearchResultsInput,
): Promise<SearchSimilarChunksResult[]> {
  if (input.requestedWorkspaceId !== input.currentWorkspaceId) {
    throw new Error("You do not have access to this workspace.");
  }

  const query = input.query.trim();

  if (!query) {
    throw new Error("A search query is required.");
  }

  const limit = clampLimit(input.limit);
  const [queryEmbedding] = await input.provider.embedMany([query]);
  const rpcParams = buildMatchChunksRpcParams(
    input.currentWorkspaceId,
    queryEmbedding,
    limit,
    input.similarityThreshold,
  );

  const rows = await input.runMatchQuery(rpcParams);

  if (rows.length === 0) {
    return [];
  }

  const documentIds = Array.from(new Set(rows.map((row) => row.document_id)));
  const documentNameById = await input.loadDocumentNames(input.currentWorkspaceId, documentIds);

  return mapMatchRowsToSearchResults(rows, documentNameById, limit, input.similarityThreshold);
}
