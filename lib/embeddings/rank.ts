import { cosineSimilarity } from "@/lib/embeddings/similarity";

export type ScoredChunkCandidate = {
  id: string;
  documentId: string;
  workspaceId: string;
  content: string;
  metadata: Record<string, unknown> | null;
  embedding: number[] | null;
};

export type ScoredChunkResult = {
  chunkId: string;
  documentId: string;
  content: string;
  metadata: Record<string, unknown> | null;
  similarity: number;
};

/**
 * Ranks candidate chunks by cosine similarity to a query embedding.
 *
 * This re-checks workspaceId on every candidate (defense in depth): even if
 * the caller's data-fetching query had a bug and returned chunks from another
 * workspace, they are dropped here before ranking or being returned.
 */
export function rankChunksBySimilarity(
  workspaceId: string,
  candidates: ScoredChunkCandidate[],
  queryEmbedding: number[],
  limit: number,
): ScoredChunkResult[] {
  return candidates
    .filter((candidate) => candidate.workspaceId === workspaceId)
    .filter((candidate): candidate is ScoredChunkCandidate & { embedding: number[] } =>
      Array.isArray(candidate.embedding),
    )
    .map((candidate) => ({
      chunkId: candidate.id,
      documentId: candidate.documentId,
      content: candidate.content,
      metadata: candidate.metadata,
      similarity: cosineSimilarity(candidate.embedding, queryEmbedding),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, Math.max(0, limit));
}
