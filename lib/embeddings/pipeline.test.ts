import assert from "node:assert/strict";
import test from "node:test";
import { embedDocumentChunks, searchChunksBySimilarity } from "@/lib/embeddings/pipeline";
import { MockEmbeddingProvider } from "@/lib/embeddings/mock-provider";
import type { ScoredChunkCandidate } from "@/lib/embeddings/rank";

test("embedDocumentChunks indexes every chunk of a document exactly once", async () => {
  const provider = new MockEmbeddingProvider(32);
  const chunks = [
    { id: "chunk-1", chunkIndex: 0, content: "First chunk of the document" },
    { id: "chunk-2", chunkIndex: 1, content: "Second chunk of the document" },
  ];
  const saved = new Map<string, number[]>();

  const result = await embedDocumentChunks({
    provider,
    fetchChunks: async () => chunks,
    saveEmbedding: async (chunkId, embedding) => {
      saved.set(chunkId, embedding);
    },
  });

  assert.equal(result.chunkCount, 2);
  assert.equal(saved.size, 2);
  assert.equal(saved.get("chunk-1")?.length, 32);
  assert.deepEqual(saved.get("chunk-1"), await provider.embed(chunks[0].content));
});

test("embedDocumentChunks throws when a document has no chunks yet", async () => {
  const provider = new MockEmbeddingProvider(16);

  await assert.rejects(
    () => embedDocumentChunks({ provider, fetchChunks: async () => [], saveEmbedding: async () => {} }),
    /no chunks/i,
  );
});

test("searchChunksBySimilarity returns ranked results for the requesting workspace only", async () => {
  const provider = new MockEmbeddingProvider(32);
  const sharedText = "Q4 renewal terms for the Siemens contract";

  const rawCandidates = [
    { id: "a1", documentId: "doc-a", workspaceId: "workspace-a", content: sharedText },
    { id: "b1", documentId: "doc-b", workspaceId: "workspace-b", content: sharedText },
  ];

  const candidates: ScoredChunkCandidate[] = await Promise.all(
    rawCandidates.map(async (candidate) => ({
      ...candidate,
      metadata: null,
      embedding: await provider.embed(candidate.content),
    })),
  );

  const results = await searchChunksBySimilarity("workspace-a", sharedText, 10, {
    provider,
    fetchCandidates: async () => candidates,
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].chunkId, "a1");
  assert.ok(results[0].similarity > 0.99);
});

test("searchChunksBySimilarity returns an empty array when nothing matches the workspace", async () => {
  const provider = new MockEmbeddingProvider(16);
  const candidates: ScoredChunkCandidate[] = [
    {
      id: "b1",
      documentId: "doc-b",
      workspaceId: "workspace-b",
      content: "Something",
      metadata: null,
      embedding: await provider.embed("Something"),
    },
  ];

  const results = await searchChunksBySimilarity("workspace-a", "Something", 10, {
    provider,
    fetchCandidates: async () => candidates,
  });

  assert.deepEqual(results, []);
});
