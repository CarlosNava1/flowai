import { rankChunksBySimilarity, type ScoredChunkCandidate, type ScoredChunkResult } from "@/lib/embeddings/rank";
import type { EmbeddingProvider } from "@/lib/embeddings/types";

export type IndexableChunk = {
  id: string;
  chunkIndex: number;
  content: string;
};

export type EmbedChunksDependencies = {
  provider: EmbeddingProvider;
  fetchChunks: () => Promise<IndexableChunk[]>;
  saveEmbedding: (chunkId: string, embedding: number[]) => Promise<void>;
};

export type EmbedChunksResult = {
  chunkCount: number;
};

// Pure indexing pipeline: document -> chunks -> EmbeddingProvider -> embeddings.
// Data access is injected so this can run against Supabase in production and
// against an in-memory fake in tests, with no real database required.
export async function embedDocumentChunks(deps: EmbedChunksDependencies): Promise<EmbedChunksResult> {
  const chunks = await deps.fetchChunks();

  if (chunks.length === 0) {
    throw new Error("This document has no chunks to index yet.");
  }

  const embeddings = await deps.provider.embedMany(chunks.map((chunk) => chunk.content));

  for (let index = 0; index < chunks.length; index += 1) {
    await deps.saveEmbedding(chunks[index].id, embeddings[index]);
  }

  return { chunkCount: chunks.length };
}

export type SearchDependencies = {
  provider: EmbeddingProvider;
  fetchCandidates: () => Promise<ScoredChunkCandidate[]>;
};

// Pure search pipeline: query -> EmbeddingProvider -> similarity ranking.
export async function searchChunksBySimilarity(
  workspaceId: string,
  query: string,
  limit: number,
  deps: SearchDependencies,
): Promise<ScoredChunkResult[]> {
  const [queryEmbedding] = await deps.provider.embedMany([query]);
  const candidates = await deps.fetchCandidates();

  return rankChunksBySimilarity(workspaceId, candidates, queryEmbedding, limit);
}
