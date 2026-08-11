import assert from "node:assert/strict";
import test from "node:test";
import {
  embedChunksForDocument,
  isFullyEmbedded,
  type SupabaseServerClient,
} from "@/lib/documents/embedding-sync";

type FakeChunkRow = { id: string; chunk_index: number; content: string };

function createFakeSupabase(options: {
  chunks: FakeChunkRow[];
  onUpdate?: (chunkId: string, workspaceId: string, embedding: number[]) => void;
  failUpdateForChunkId?: string;
}) {
  const calls = { selectFilters: [] as { document: string; workspace: string }[], updateFilters: [] as { chunk: string; workspace: string }[] };

  const fake = {
    from(table: string) {
      assert.equal(table, "document_chunks");

      return {
        select() {
          return {
            eq(_column: string, documentId: string) {
              return {
                eq(_column2: string, workspaceId: string) {
                  calls.selectFilters.push({ document: documentId, workspace: workspaceId });

                  return {
                    order() {
                      return Promise.resolve({ data: options.chunks, error: null });
                    },
                  };
                },
              };
            },
          };
        },
        update(values: { embedding: number[] }) {
          return {
            eq(_column: string, chunkId: string) {
              return {
                eq(_column2: string, workspaceId: string) {
                  calls.updateFilters.push({ chunk: chunkId, workspace: workspaceId });

                  if (options.failUpdateForChunkId && chunkId === options.failUpdateForChunkId) {
                    return Promise.resolve({ error: { message: "Simulated update failure" } });
                  }

                  options.onUpdate?.(chunkId, workspaceId, values.embedding);
                  return Promise.resolve({ error: null });
                },
              };
            },
          };
        },
      };
    },
  };

  return { fake: fake as unknown as SupabaseServerClient, calls };
}

test("successful processing triggers embedding generation and saves vectors", async () => {
  const saved = new Map<string, number[]>();
  const { fake } = createFakeSupabase({
    chunks: [
      { id: "chunk-1", chunk_index: 0, content: "Deep learning architectures for RF spectrum analysis." },
      { id: "chunk-2", chunk_index: 1, content: "CNNs are used for spectrogram classification." },
    ],
    onUpdate: (chunkId, _workspaceId, embedding) => saved.set(chunkId, embedding),
  });

  const result = await embedChunksForDocument(fake, "workspace-1", "doc-1");

  assert.equal(result.chunkCount, 2);
  assert.equal(saved.size, 2);
  assert.equal(saved.get("chunk-1")?.length, result.dimension);
});

test("no chunks yet means embedding is never attempted (extraction failure case)", async () => {
  let updateCalled = false;
  const { fake } = createFakeSupabase({
    chunks: [],
    onUpdate: () => {
      updateCalled = true;
    },
  });

  await assert.rejects(() => embedChunksForDocument(fake, "workspace-1", "doc-1"), /no chunks/i);
  assert.equal(updateCalled, false);
});

test("an embedding save failure surfaces as an error instead of silently succeeding", async () => {
  const { fake } = createFakeSupabase({
    chunks: [{ id: "chunk-1", chunk_index: 0, content: "Some content" }],
    failUpdateForChunkId: "chunk-1",
  });

  await assert.rejects(() => embedChunksForDocument(fake, "workspace-1", "doc-1"), /Simulated update failure/);
});

test("every fetch and save call is scoped to the requested workspace", async () => {
  const { fake, calls } = createFakeSupabase({
    chunks: [{ id: "chunk-1", chunk_index: 0, content: "Some content" }],
  });

  await embedChunksForDocument(fake, "workspace-a", "doc-1");

  assert.equal(calls.selectFilters.length, 1);
  assert.equal(calls.selectFilters[0].workspace, "workspace-a");
  assert.equal(calls.updateFilters.length, 1);
  assert.equal(calls.updateFilters[0].workspace, "workspace-a");
});

test("isFullyEmbedded is false for an empty chunk set", () => {
  assert.equal(isFullyEmbedded([]), false);
});

test("isFullyEmbedded is false when any chunk is missing an embedding", () => {
  assert.equal(
    isFullyEmbedded([{ embedding: [0.1, 0.2] }, { embedding: null }]),
    false,
  );
});

test("isFullyEmbedded is true when every chunk already has an embedding (idempotent skip)", () => {
  assert.equal(
    isFullyEmbedded([{ embedding: [0.1, 0.2] }, { embedding: [0.3, 0.4] }]),
    true,
  );
});
