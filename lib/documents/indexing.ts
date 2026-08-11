import { getDocumentRowById, type DocumentApiContext } from "@/lib/documents/server";
import { embedChunksForDocument, isFullyEmbedded } from "@/lib/documents/embedding-sync";
import { getEmbeddingProvider } from "@/lib/embeddings/provider";

export type IndexDocumentResult = {
  documentId: string;
  chunkCount: number;
  provider: string;
  dimension: number;
  skipped: boolean;
};

// Only documents already fully processed (status='ready') can be manually
// re-indexed through this function. Automatic indexing during upload/retry
// happens separately in server.ts, before the document is marked ready.
export async function indexDocument(
  context: DocumentApiContext,
  documentId: string,
): Promise<IndexDocumentResult> {
  const document = await getDocumentRowById(context, documentId);

  if (!document) {
    throw new Error("Document not found.");
  }

  if (document.status !== "ready") {
    throw new Error(
      `Only documents with status "ready" can be indexed (current status: "${document.status}").`,
    );
  }

  const { data: existingChunks, error: existingChunksError } = await context.supabase
    .from("document_chunks")
    .select("id, embedding")
    .eq("document_id", document.id)
    .eq("workspace_id", context.workspace.id);

  if (existingChunksError) {
    throw new Error(existingChunksError.message);
  }

  const chunkRows = existingChunks ?? [];

  if (chunkRows.length === 0) {
    throw new Error("This document has no chunks to index yet.");
  }

  // Idempotent: never recreate or duplicate embeddings that are already valid.
  if (isFullyEmbedded(chunkRows)) {
    const provider = getEmbeddingProvider();

    return {
      documentId: document.id,
      chunkCount: chunkRows.length,
      provider: provider.name,
      dimension: provider.dimension,
      skipped: true,
    };
  }

  const result = await embedChunksForDocument(context.supabase, context.workspace.id, document.id);

  return {
    documentId: document.id,
    chunkCount: result.chunkCount,
    provider: result.provider,
    dimension: result.dimension,
    skipped: false,
  };
}

