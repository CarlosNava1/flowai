import assert from "node:assert/strict";
import test from "node:test";
import { cosineSimilarity } from "@/lib/embeddings/similarity";
import { rankChunksBySimilarity, type ScoredChunkCandidate } from "@/lib/embeddings/rank";
import { MockEmbeddingProvider } from "@/lib/embeddings/mock-provider";

test("cosineSimilarity of identical vectors is 1", () => {
  const vector = [1, 0, 0];
  assert.ok(Math.abs(cosineSimilarity(vector, vector) - 1) < 1e-9);
});

test("cosineSimilarity throws on mismatched dimensions", () => {
  assert.throws(() => cosineSimilarity([1, 0], [1, 0, 0]));
});

test("rankChunksBySimilarity only returns chunks from the requested workspace", async () => {
  const provider = new MockEmbeddingProvider(32);
  const contentA = "Workspace A knowledge about invoices";
  const contentB = "Workspace B knowledge about invoices";

  const candidates: ScoredChunkCandidate[] = [
    {
      id: "chunk-a",
      documentId: "doc-a",
      workspaceId: "workspace-a",
      content: contentA,
      metadata: null,
      embedding: await provider.embed(contentA),
    },
    {
      id: "chunk-b",
      documentId: "doc-b",
      workspaceId: "workspace-b",
      content: contentB,
      metadata: null,
      embedding: await provider.embed(contentB),
    },
  ];

  const queryEmbedding = await provider.embed("invoices");
  const results = rankChunksBySimilarity("workspace-a", candidates, queryEmbedding, 10);

  assert.equal(results.length, 1);
  assert.equal(results[0].chunkId, "chunk-a");
});

test("rankChunksBySimilarity ignores chunks without an embedding yet", async () => {
  const provider = new MockEmbeddingProvider(16);
  const candidates: ScoredChunkCandidate[] = [
    { id: "chunk-1", documentId: "doc-1", workspaceId: "ws", content: "text", metadata: null, embedding: null },
  ];

  const queryEmbedding = await provider.embed("text");
  const results = rankChunksBySimilarity("ws", candidates, queryEmbedding, 10);

  assert.equal(results.length, 0);
});

test("rankChunksBySimilarity ranks an exact content match first and respects the limit", async () => {
  const provider = new MockEmbeddingProvider(32);
  const queryText = "Renewal date for the Siemens contract";
  const contents = [queryText, "Unrelated grocery list", "Another unrelated note"];

  const candidates: ScoredChunkCandidate[] = await Promise.all(
    contents.map(async (content, index) => ({
      id: `chunk-${index}`,
      documentId: "doc-1",
      workspaceId: "ws",
      content,
      metadata: null,
      embedding: await provider.embed(content),
    })),
  );

  const queryEmbedding = await provider.embed(queryText);
  const results = rankChunksBySimilarity("ws", candidates, queryEmbedding, 2);

  assert.equal(results.length, 2);
  assert.equal(results[0].chunkId, "chunk-0");
  assert.ok(Math.abs(results[0].similarity - 1) < 1e-9);
});
