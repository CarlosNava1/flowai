import { getCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";
import { getEmbeddingProvider } from "@/lib/embeddings/provider";
import {
  buildSearchResults,
  type MatchDocumentChunksRow,
} from "@/lib/documents/search-core";

export type SearchSimilarChunksOptions = {
  workspaceId: string;
  query: string;
  limit?: number;
  similarityThreshold?: number;
};

export type SearchSimilarChunksResult = {
  chunkId: string;
  documentId: string;
  documentName: string;
  similarity: number;
  content: string;
  metadata: Record<string, unknown> | null;
};

// Server-side semantic search over a single workspace's document_chunks.
// The caller-supplied workspaceId is never trusted as authority: it must
// match the workspace the authenticated session actually belongs to.
export async function searchSimilarChunks(
  options: SearchSimilarChunksOptions,
): Promise<SearchSimilarChunksResult[]> {
  const context = await getCurrentWorkspace();

  if (!context) {
    throw new Error("Authentication required.");
  }

  const supabase = await createClient();
  const provider = getEmbeddingProvider();

  return buildSearchResults({
    requestedWorkspaceId: options.workspaceId,
    currentWorkspaceId: context.workspace.id,
    query: options.query,
    limit: options.limit,
    similarityThreshold: options.similarityThreshold,
    provider,
    runMatchQuery: async (params) => {
      const { data, error } = await supabase.rpc("match_document_chunks", params);

      if (error) {
        throw new Error(error.message);
      }

      return (data ?? []) as MatchDocumentChunksRow[];
    },
    loadDocumentNames: async (workspaceId, documentIds) => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .in("id", documentIds);

      if (error) {
        throw new Error(error.message);
      }

      return new Map((data ?? []).map((row) => [row.id, row.name] as const));
    },
  });
}
