import type { createClient } from "@/lib/supabase/server";
import { EMBEDDING_DIMENSION, getEmbeddingProvider } from "@/lib/embeddings/provider";
import { embedDocumentChunks } from "@/lib/embeddings/pipeline";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type EmbedChunksForDocumentResult = {
  chunkCount: number;
  provider: string;
  dimension: number;
};

export type ChunkEmbeddingState = {
  embedding: number[] | string | null | undefined;
};

// A document is already fully indexed when every one of its chunks already
// carries an embedding. Used to keep manual re-indexing idempotent.
export function isFullyEmbedded(chunks: ChunkEmbeddingState[]): boolean {
  return chunks.length > 0 && chunks.every((chunk) => chunk.embedding !== null && chunk.embedding !== undefined);
}

// Core embedding step shared by the automatic post-processing pipeline
// (server.ts, called before a document is marked ready) and the manual
// re-index API route (indexing.ts). Assumes chunks already exist and does
// not know or care about document status.
export async function embedChunksForDocument(
  supabase: SupabaseServerClient,
  workspaceId: string,
  documentId: string,
): Promise<EmbedChunksForDocumentResult> {
  const provider = getEmbeddingProvider();

  if (provider.dimension !== EMBEDDING_DIMENSION) {
    throw new Error(
      `Embedding provider dimension (${provider.dimension}) does not match document_chunks.embedding dimension (${EMBEDDING_DIMENSION}).`,
    );
  }

  const result = await embedDocumentChunks({
    provider,
    fetchChunks: async () => {
      const { data, error } = await supabase
        .from("document_chunks")
        .select("id, chunk_index, content")
        .eq("document_id", documentId)
        .eq("workspace_id", workspaceId)
        .order("chunk_index", { ascending: true });

      if (error) {
        throw new Error(error.message);
      }

      return (data ?? []).map((row) => ({
        id: row.id,
        chunkIndex: row.chunk_index,
        content: row.content,
      }));
    },
    saveEmbedding: async (chunkId, embedding) => {
      const { error } = await supabase
        .from("document_chunks")
        .update({ embedding })
        .eq("id", chunkId)
        .eq("workspace_id", workspaceId);

      if (error) {
        throw new Error(error.message);
      }
    },
  });

  return { chunkCount: result.chunkCount, provider: provider.name, dimension: provider.dimension };
}
