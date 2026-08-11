import { MockEmbeddingProvider, MOCK_EMBEDDING_DIMENSION } from "@/lib/embeddings/mock-provider";
import type { EmbeddingProvider } from "@/lib/embeddings/types";

// Must match document_chunks.embedding vector(N) in supabase/schema.sql.
export const EMBEDDING_DIMENSION = MOCK_EMBEDDING_DIMENSION;

let cachedProvider: EmbeddingProvider | null = null;

/**
 * Single swap point for the embedding backend. Today this always returns
 * MockEmbeddingProvider (no external calls, no OpenAI). Once OpenAI billing
 * is restored, add an OpenAIEmbeddingProvider implementing EmbeddingProvider
 * and select it here (e.g. behind an env flag) without touching indexing.ts,
 * search.ts, or any other caller.
 */
export function getEmbeddingProvider(): EmbeddingProvider {
  if (!cachedProvider) {
    cachedProvider = new MockEmbeddingProvider(EMBEDDING_DIMENSION);
  }

  return cachedProvider;
}
