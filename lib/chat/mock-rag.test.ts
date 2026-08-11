import assert from "node:assert/strict";
import test from "node:test";
import { generateMockRagResponse } from "@/lib/chat/mock-rag";
import type { SearchSimilarChunksResult } from "@/lib/documents/search";

function makeChunk(overrides: Partial<SearchSimilarChunksResult> = {}): SearchSimilarChunksResult {
  return {
    chunkId: "chunk-1",
    documentId: "doc-1",
    documentName: "policy.pdf",
    similarity: 0.91,
    content: "The cancellation notice period is 30 days before renewal.",
    metadata: { page_start: 3, page_end: 3 },
    ...overrides,
  };
}

test("question with chunks returns sources", () => {
  const rag = generateMockRagResponse("What is the cancellation period?", [makeChunk()]);

  assert.equal(rag.sources.length, 1);
  assert.equal(rag.sources[0].documentName, "policy.pdf");
  assert.equal(rag.sources[0].location, "Page 3");
});

test("question without chunks returns empty sources", () => {
  const rag = generateMockRagResponse("Any NDA terms?", []);

  assert.equal(rag.sources.length, 0);
  assert.match(rag.content, /No encontre informacion relevante/i);
});

test("mock response does not invent content outside retrieved chunks", () => {
  const chunkA = makeChunk({
    chunkId: "chunk-a",
    content: "All invoices are due within 15 days.",
  });
  const chunkB = makeChunk({
    chunkId: "chunk-b",
    content: "Late payment fee is 2% monthly.",
  });

  const rag = generateMockRagResponse("How are invoices handled?", [chunkA, chunkB]);

  assert.match(rag.content, /All invoices are due within 15 days\./);
  assert.match(rag.content, /Late payment fee is 2% monthly\./);
  assert.doesNotMatch(rag.content, /invented policy text/i);
});
