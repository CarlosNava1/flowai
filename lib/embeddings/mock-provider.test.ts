import assert from "node:assert/strict";
import test from "node:test";
import { MockEmbeddingProvider, MOCK_EMBEDDING_DIMENSION } from "@/lib/embeddings/mock-provider";

test("same text produces the same embedding", async () => {
  const provider = new MockEmbeddingProvider();
  const a = await provider.embed("Renewal date for the Siemens contract");
  const b = await provider.embed("Renewal date for the Siemens contract");

  assert.deepEqual(a, b);
});

test("different texts produce different embeddings", async () => {
  const provider = new MockEmbeddingProvider();
  const a = await provider.embed("Renewal date for the Siemens contract");
  const b = await provider.embed("Quarterly revenue summary");

  assert.notDeepEqual(a, b);
});

test("embeddings use the configured fixed dimension", async () => {
  const provider = new MockEmbeddingProvider();
  const vector = await provider.embed("Any text");

  assert.equal(vector.length, MOCK_EMBEDDING_DIMENSION);
});

test("embedMany matches calling embed for each input individually", async () => {
  const provider = new MockEmbeddingProvider(64);
  const texts = ["alpha", "beta", "gamma"];

  const many = await provider.embedMany(texts);
  const single = await Promise.all(texts.map((text) => provider.embed(text)));

  assert.deepEqual(many, single);
});
