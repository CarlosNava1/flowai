import { createHash } from "node:crypto";
import type { EmbeddingProvider } from "@/lib/embeddings/types";

// Matches document_chunks.embedding vector(1536) in supabase/schema.sql.
// Keep in sync until a real embeddings model is selected (see provider.ts).
export const MOCK_EMBEDDING_DIMENSION = 1536;

function hashTextToSeed(text: string): number {
  const digest = createHash("sha256").update(text).digest();
  return digest.readUInt32BE(0);
}

// Deterministic PRNG (mulberry32): same seed always yields the same sequence.
function mulberry32(seed: number): () => number {
  let state = seed;

  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalize(vector: number[]): number[] {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / magnitude);
}

/**
 * Deterministic, fully offline embedding provider used while OpenAI billing
 * is unavailable. It is NOT a semantic embedding model: it has no notion of
 * meaning, language, or similarity between related concepts. It only
 * guarantees the two properties the rest of the pipeline depends on:
 *   - the same input text always produces the same vector
 *   - different input texts produce (with overwhelming probability) different vectors
 * This lets the indexing/search infrastructure be built and tested end to
 * end before swapping in a real provider (e.g. OpenAIEmbeddingProvider).
 */
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = "mock-deterministic-v1";
  readonly dimension: number;

  constructor(dimension: number = MOCK_EMBEDDING_DIMENSION) {
    this.dimension = dimension;
  }

  async embed(text: string): Promise<number[]> {
    const normalizedText = text.normalize("NFKC").trim().toLowerCase();
    const random = mulberry32(hashTextToSeed(normalizedText));
    const vector = new Array<number>(this.dimension);

    for (let index = 0; index < this.dimension; index += 1) {
      vector[index] = random() * 2 - 1;
    }

    return normalize(vector);
  }

  async embedMany(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map((text) => this.embed(text)));
  }
}
