import assert from "node:assert/strict";
import test from "node:test";
import { MockEmbeddingProvider } from "@/lib/embeddings/mock-provider";
import {
  buildMatchChunksRpcParams,
  buildSearchResults,
  mapMatchRowsToSearchResults,
  toVectorLiteral,
  type MatchDocumentChunksRow,
} from "@/lib/documents/search-core";

test("toVectorLiteral serializes vectors for pgvector RPC parameter", () => {
  assert.equal(toVectorLiteral([0.1, -0.2, 0]), "[0.1,-0.2,0]");
});

test("buildMatchChunksRpcParams applies topK clamp and threshold", () => {
  const embedding = [0.1, 0.2, 0.3];

  const withThreshold = buildMatchChunksRpcParams("ws", embedding, 99, 0.7);
  assert.equal(withThreshold.p_workspace_id, "ws");
  assert.equal(withThreshold.p_match_count, 20);
  assert.equal(withThreshold.p_similarity_threshold, 0.7);

  const defaultLimit = buildMatchChunksRpcParams("ws", embedding, 0);
  assert.equal(defaultLimit.p_match_count, 1);
  assert.equal(defaultLimit.p_similarity_threshold, null);
});

test("mapMatchRowsToSearchResults orders by similarity descending and applies topK", () => {
  const rows: MatchDocumentChunksRow[] = [
    {
      chunk_id: "chunk-low",
      document_id: "doc-a",
      content: "low",
      metadata: null,
      similarity: 0.55,
    },
    {
      chunk_id: "chunk-high",
      document_id: "doc-a",
      content: "high",
      metadata: null,
      similarity: 0.92,
    },
    {
      chunk_id: "chunk-mid",
      document_id: "doc-b",
      content: "mid",
      metadata: null,
      similarity: 0.71,
    },
  ];

  const names = new Map([
    ["doc-a", "a.pdf"],
    ["doc-b", "b.pdf"],
  ]);

  const mapped = mapMatchRowsToSearchResults(rows, names, 2);

  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].chunkId, "chunk-high");
  assert.equal(mapped[1].chunkId, "chunk-mid");
});

test("mapMatchRowsToSearchResults applies similarity threshold", () => {
  const rows: MatchDocumentChunksRow[] = [
    {
      chunk_id: "chunk-1",
      document_id: "doc-a",
      content: "one",
      metadata: null,
      similarity: 0.65,
    },
    {
      chunk_id: "chunk-2",
      document_id: "doc-a",
      content: "two",
      metadata: null,
      similarity: 0.4,
    },
  ];

  const mapped = mapMatchRowsToSearchResults(rows, new Map([["doc-a", "a.pdf"]]), 5, 0.6);
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].chunkId, "chunk-1");
});

test("buildSearchResults enforces workspace isolation before RPC", async () => {
  const provider = new MockEmbeddingProvider(16);

  await assert.rejects(
    () =>
      buildSearchResults({
        requestedWorkspaceId: "workspace-a",
        currentWorkspaceId: "workspace-b",
        query: "find policy",
        provider,
        runMatchQuery: async () => [],
        loadDocumentNames: async () => new Map(),
      }),
    /do not have access/i,
  );
});

test("buildSearchResults calls RPC and maps returned rows", async () => {
  const provider = new MockEmbeddingProvider(8);
  const seen: { workspaceId?: string; matchCount?: number; threshold?: number | null } = {};

  const results = await buildSearchResults({
    requestedWorkspaceId: "workspace-a",
    currentWorkspaceId: "workspace-a",
    query: "termination notice",
    limit: 5,
    similarityThreshold: 0.3,
    provider,
    runMatchQuery: async (params) => {
      seen.workspaceId = params.p_workspace_id;
      seen.matchCount = params.p_match_count;
      seen.threshold = params.p_similarity_threshold;

      return [
        {
          chunk_id: "chunk-1",
          document_id: "doc-1",
          content: "Termination requires 30 days notice.",
          metadata: { page_start: 2, page_end: 2 },
          similarity: 0.81,
        },
      ];
    },
    loadDocumentNames: async () => new Map([["doc-1", "contract.pdf"]]),
  });

  assert.equal(seen.workspaceId, "workspace-a");
  assert.equal(seen.matchCount, 5);
  assert.equal(seen.threshold, 0.3);
  assert.equal(results.length, 1);
  assert.equal(results[0].documentName, "contract.pdf");
});
