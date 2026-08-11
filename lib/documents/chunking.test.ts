import assert from "node:assert/strict";
import test from "node:test";
import { buildStructuralChunks, CHUNK_OVERLAP, CHUNK_TARGET_SIZE, type TextSegment } from "@/lib/documents/chunking";

function segment(text: string, metadata: Record<string, unknown> = {}): TextSegment {
  return { text, metadata };
}

test("text with paragraphs respects paragraph boundaries when they fit together", () => {
  const segments = [
    segment("Intro paragraph about the project.", { paragraph: 1 }),
    segment("Second paragraph with more detail.", { paragraph: 2 }),
    segment("Third and final paragraph.", { paragraph: 3 }),
  ];

  const chunks = buildStructuralChunks(segments);

  assert.equal(chunks.length, 1);
  assert.match(chunks[0].content, /Intro paragraph/);
  assert.match(chunks[0].content, /Second paragraph/);
  assert.match(chunks[0].content, /Third and final paragraph/);
  assert.equal(chunks[0].metadata.paragraph_start, 1);
  assert.equal(chunks[0].metadata.paragraph_end, 3);
});

test("long text generates multiple chunks once the target size is exceeded", () => {
  const paragraphs = Array.from({ length: 20 }, (_, index) =>
    segment(`Paragraph number ${index + 1}. `.repeat(20).trim(), { paragraph: index + 1 }),
  );

  const chunks = buildStructuralChunks(paragraphs);

  assert.ok(chunks.length > 1);
  chunks.forEach((chunk) => {
    assert.ok(chunk.content.length <= CHUNK_TARGET_SIZE + CHUNK_OVERLAP + 50);
  });
});

test("consecutive chunks overlap by carrying whole trailing segments forward", () => {
  const paragraphs = Array.from({ length: 6 }, (_, index) =>
    segment(`Paragraph ${index + 1}: ${"content ".repeat(40).trim()}`, { paragraph: index + 1 }),
  );

  const chunks = buildStructuralChunks(paragraphs);

  assert.ok(chunks.length > 1);

  const firstChunkLastParagraphMatch = chunks[0].content.match(/Paragraph (\d+):[^]*$/);
  assert.ok(firstChunkLastParagraphMatch);

  const overlapText = firstChunkLastParagraphMatch![0].split("\n\n").pop()!;
  assert.ok(chunks[1].content.includes(overlapText.slice(0, 20)));
});

test("never cuts a word in half even when a single segment exceeds the max size", () => {
  const hugeParagraph = Array.from({ length: 400 }, (_, index) => `word${index}`).join(" ");
  const chunks = buildStructuralChunks([segment(hugeParagraph, { paragraph: 1 })]);

  assert.ok(chunks.length > 1);

  chunks.forEach((chunk) => {
    assert.doesNotMatch(chunk.content, /word\d+word\d+/);
    assert.ok(!chunk.content.startsWith(" "));
    assert.ok(!chunk.content.endsWith(" "));
  });
});

test("PDF-style segments produce page_start/page_end metadata", () => {
  const segments = [
    segment("Block from page one.", { page: 1 }),
    segment("Another block still on page one.", { page: 1 }),
    segment("Block from page two.", { page: 2 }),
  ];

  const chunks = buildStructuralChunks(segments);

  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].metadata.page_start, 1);
  assert.equal(chunks[0].metadata.page_end, 2);
});

test("a chunk fully contained in one page reports page_start === page_end", () => {
  const bigPageOneText = "Alpha beta gamma. ".repeat(90).trim();
  const segments = [segment(bigPageOneText, { page: 1 }), segment("Short page two block.", { page: 2 })];

  const chunks = buildStructuralChunks(segments);
  const firstChunk = chunks[0];

  assert.equal(firstChunk.metadata.page_start, 1);
  assert.equal(firstChunk.metadata.page_end, 1);
});

test("DOCX-style segments produce paragraph_start/paragraph_end metadata", () => {
  const segments = [
    segment("Paragraph one content.", { paragraph: 1 }),
    segment("Paragraph two content.", { paragraph: 2 }),
  ];

  const chunks = buildStructuralChunks(segments);

  assert.equal(chunks[0].metadata.paragraph_start, 1);
  assert.equal(chunks[0].metadata.paragraph_end, 2);
});

test("CSV rows are never split in half, even across chunk boundaries", () => {
  const rows = Array.from({ length: 50 }, (_, index) =>
    segment(`Row ${index + 1}: id: ${index + 1} | name: Customer ${index + 1} | amount: ${index * 10}`, {
      row: index + 1,
    }),
  );

  const chunks = buildStructuralChunks(rows);
  const fullRowTexts = new Set(rows.map((row) => row.text));

  chunks.forEach((chunk) => {
    const linesInChunk = chunk.content.split("\n\n");
    linesInChunk.forEach((line) => {
      assert.ok(fullRowTexts.has(line), `Row was split or altered: "${line}"`);
    });
  });

  assert.ok(chunks.length > 1);
  assert.equal(typeof chunks[0].metadata.row_start, "number");
  assert.equal(typeof chunks[0].metadata.row_end, "number");
});

test("chunking is deterministic: same segments in, same chunks out", () => {
  const segments = Array.from({ length: 15 }, (_, index) =>
    segment(`Deterministic paragraph ${index + 1} with stable content.`, { paragraph: index + 1 }),
  );

  const first = buildStructuralChunks(segments);
  const second = buildStructuralChunks(segments);

  assert.deepEqual(first, second);
});

test("technical code content is preserved verbatim inside a single segment", () => {
  const codeBlock = [
    "def build_autoencoder(input_shape):",
    "    input_img = layers.Input(shape=input_shape)",
    "    encoded = layers.Conv1D(16, 7, activation='relu', padding='same')(input_img)",
    "    decoded = layers.Conv1D(1, 7, activation='sigmoid', padding='same')(encoded)",
    "    autoencoder = models.Model(input_img, decoded)",
    "    return autoencoder",
  ].join("\n");

  const chunks = buildStructuralChunks([segment(codeBlock, { page: 5 })]);

  assert.equal(chunks.length, 1);
  assert.match(chunks[0].content, /layers\.Conv1D\(16, 7, activation='relu', padding='same'\)/);
  assert.match(chunks[0].content, /decoded = layers\.Conv1D\(1, 7,/);
  assert.match(chunks[0].content, /autoencoder = models\.Model\(input_img, decoded\)/);
});

test("numbers, math symbols, and identifiers are not stripped by chunking", () => {
  const technicalText =
    "The RF spectrum was sampled at f_s = 2.4 GHz with SNR >= 12 dB and a 1024-point FFT. " +
    "Error rate epsilon_1 = 0.0034, threshold theta >= 0.5, and array shape (batch, 1024, 1).";

  const chunks = buildStructuralChunks([segment(technicalText, { paragraph: 1 })]);

  assert.equal(chunks.length, 1);
  assert.match(chunks[0].content, /f_s = 2\.4 GHz/);
  assert.match(chunks[0].content, /SNR >= 12 dB/);
  assert.match(chunks[0].content, /epsilon_1 = 0\.0034/);
  assert.match(chunks[0].content, /\(batch, 1024, 1\)/);
});

test("a realistic technical PDF fixture never mixes unrelated blocks mid-token", () => {
  const pageOneBlocks = [
    segment("3. Detecci\u00f3n de Arm\u00f3nicos", { page: 3 }),
    segment(
      "Las redes convolucionales 1D son adecuadas para detectar patrones locales en secuencias de espectro RF, especialmente arm\u00f3nicos peri\u00f3dicos.",
      { page: 3 },
    ),
    segment(
      [
        "class Autoencoder(nn.Module):",
        "    def __init__(self):",
        "        super().__init__()",
        "        self.encoder = nn.Conv1d(1, 16, 7)",
        "        self.decoder = nn.Conv1d(16, 1, 7)",
      ].join("\n"),
      { page: 3 },
    ),
  ];

  const pageTwoBlocks = [
    segment("4. Resultados Experimentales", { page: 4 }),
    segment("La precisi\u00f3n obtenida en el conjunto de validaci\u00f3n fue del 94.2%.", { page: 4 }),
  ];

  const chunks = buildStructuralChunks([...pageOneBlocks, ...pageTwoBlocks]);

  chunks.forEach((chunk) => {
    assert.doesNotMatch(chunk.content, /decoded = layers\.Conv1D\(1,7, autoencoder/);
    assert.doesNotMatch(chunk.content, /ra Detecci\u00f3n de Arm\u00f3nicos Las redes/);
  });

  const codeChunk = chunks.find((chunk) => chunk.content.includes("class Autoencoder"));
  assert.ok(codeChunk);
  assert.match(codeChunk!.content, /self\.decoder = nn\.Conv1d\(16, 1, 7\)/);
});
