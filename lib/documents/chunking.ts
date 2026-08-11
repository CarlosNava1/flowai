 export type TextSegment = {
  text: string;
  metadata: Record<string, unknown>;
};

export type StructuredChunk = {
  content: string;
  metadata: Record<string, unknown>;
};

export const CHUNK_TARGET_SIZE = 1200;
export const CHUNK_MAX_SIZE = 1500;
export const CHUNK_OVERLAP = 150;

function lengthWithSeparator(
  bufferLength: number,
  additionLength: number,
  separatorLength: number,
): number {
  return bufferLength === 0
    ? additionLength
    : bufferLength + separatorLength + additionLength;
}

/**
 * Splits text only at whitespace boundaries.
 * Never cuts a word in half.
 */
function splitAtWhitespaceBoundaries(
  text: string,
  maxSize: number,
): string[] {
  const words = text
    .split(/\s+/)
    .filter(Boolean);

  const parts: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current
      ? `${current} ${word}`
      : word;

    if (
      candidate.length > maxSize &&
      current
    ) {
      parts.push(current);
      current = word;
      continue;
    }

    current = candidate;
  }

  if (current) {
    parts.push(current);
  }

  return parts;
}

/**
 * Splits a large structural segment into smaller pieces.
 *
 * Order of preference:
 * 1. lines
 * 2. sentences
 * 3. whitespace
 *
 * This is only used when one individual structural
 * segment exceeds CHUNK_MAX_SIZE.
 */
function splitOversizedSegmentText(
  text: string,
): string[] {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  let units: string[];

  if (lines.length > 1) {
    units = lines;
  } else {
    units = text
      .split(
        /(?<=[.!?])\s+(?=[A-Z0-9\u00bf\u00a1])/,
      )
      .map((sentence) => sentence.trim())
      .filter(Boolean);
  }

  if (units.length === 0) {
    units = [text];
  }

  const boundedUnits =
    units.flatMap((unit) =>
      unit.length > CHUNK_MAX_SIZE
        ? splitAtWhitespaceBoundaries(
            unit,
            CHUNK_MAX_SIZE,
          )
        : [unit],
    );

  const result: string[] = [];
  let current = "";

  for (const unit of boundedUnits) {
    const candidate = current
      ? `${current}\n${unit}`
      : unit;

    if (
      candidate.length > CHUNK_TARGET_SIZE &&
      current.length > 0
    ) {
      result.push(current.trim());
      current = unit;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    result.push(current.trim());
  }

  return result;
}

function collectMetadataRange(
  contributingSegments: TextSegment[],
  key: string,
  startKey: string,
  endKey: string,
  listKey: string,
  metadata: Record<string, unknown>,
) {
  const values = Array.from(
    new Set(
      contributingSegments
        .map(
          (segment) =>
            segment.metadata[key],
        )
        .filter(
          (
            value,
          ): value is number =>
            typeof value === "number",
        ),
    ),
  );

  if (values.length === 0) {
    return;
  }

  metadata[listKey] = values;
  metadata[startKey] = Math.min(
    ...values,
  );
  metadata[endKey] = Math.max(
    ...values,
  );
}

function buildChunkMetadata(
  contributingSegments: TextSegment[],
): Record<string, unknown> {
  const metadata: Record<
    string,
    unknown
  > = {};

  collectMetadataRange(
    contributingSegments,
    "page",
    "page_start",
    "page_end",
    "pages",
    metadata,
  );

  collectMetadataRange(
    contributingSegments,
    "paragraph",
    "paragraph_start",
    "paragraph_end",
    "paragraphs",
    metadata,
  );

  collectMetadataRange(
    contributingSegments,
    "row",
    "row_start",
    "row_end",
    "rows",
    metadata,
  );

  return metadata;
}

/**
 * Returns the trailing complete structural segments
 * that should be carried into the next chunk.
 *
 * We prefer to stay within CHUNK_OVERLAP, but if the
 * last complete segment is itself larger than the
 * overlap, we carry that complete segment anyway.
 *
 * This preserves structural integrity and avoids
 * splitting PDF blocks, DOCX paragraphs or CSV rows.
 */
function getOverlapSegments(
  segments: TextSegment[],
): {
  segments: TextSegment[];
  length: number;
} {
  const overlap: TextSegment[] = [];
  let overlapLength = 0;

  for (
    let index = segments.length - 1;
    index >= 0;
    index -= 1
  ) {
    const segment = segments[index];

    const candidateLength =
      lengthWithSeparator(
        overlapLength,
        segment.text.length,
        2,
      );

    /*
     * Always carry at least the final complete
     * structural segment.
     *
     * This means a paragraph of 300 characters
     * may produce 300 characters of overlap even
     * though the target overlap is 150.
     */
    if (
      overlap.length === 0 ||
      candidateLength <= CHUNK_OVERLAP
    ) {
      overlap.unshift(segment);
      overlapLength =
        candidateLength;
      continue;
    }

    break;
  }

  return {
    segments: overlap,
    length: overlapLength,
  };
}

/**
 * Structural RAG chunker.
 *
 * Design:
 *
 * - Target chunk size: ~1200 characters.
 * - Hard maximum: ~1500 characters for normal
 *   structural segments.
 * - Consecutive chunks preserve context using
 *   complete structural segments as overlap.
 * - PDF blocks are never cut.
 * - DOCX paragraphs are never cut.
 * - CSV rows are never cut.
 * - Words are never cut.
 * - A single oversized structural segment can be
 *   split internally using safe boundaries.
 * - Metadata is preserved for pages, paragraphs
 *   and rows.
 * - Deterministic: identical input produces
 *   identical chunks.
 */
export function buildStructuralChunks(
  segments: TextSegment[],
): StructuredChunk[] {
  const cleanedSegments = segments
    .map((segment) => ({
      text: segment.text.trim(),
      metadata: segment.metadata,
    }))
    .filter(
      (segment) =>
        segment.text.length > 0,
    );

  const chunks: StructuredChunk[] = [];

  let buffer: TextSegment[] = [];
  let bufferLength = 0;

  const flush = () => {
    if (buffer.length === 0) {
      return;
    }

    chunks.push({
      content: buffer
        .map(
          (segment) =>
            segment.text,
        )
        .join("\n\n")
        .trim(),

      metadata:
        buildChunkMetadata(buffer),
    });

    buffer = [];
    bufferLength = 0;
  };

  for (const segment of cleanedSegments) {
    /*
     * If one individual structural segment is
     * larger than CHUNK_MAX_SIZE, it cannot be
     * kept intact.
     *
     * Flush the current chunk first and split
     * this segment safely.
     */
    if (
      segment.text.length >
      CHUNK_MAX_SIZE
    ) {
      flush();

      const pieces =
        splitOversizedSegmentText(
          segment.text,
        );

      for (const piece of pieces) {
        chunks.push({
          content: piece,
          metadata:
            buildChunkMetadata([
              segment,
            ]),
        });
      }

      continue;
    }

    const nextLength =
      lengthWithSeparator(
        bufferLength,
        segment.text.length,
        2,
      );

    /*
     * Current chunk is full.
     *
     * Before starting the next chunk, keep the
     * last complete structural segment(s) as
     * overlap.
     */
    if (
      nextLength > CHUNK_TARGET_SIZE &&
      buffer.length > 0
    ) {
      const previousBuffer =
        [...buffer];

      flush();

      const overlap =
        getOverlapSegments(
          previousBuffer,
        );

      buffer = overlap.segments;
      bufferLength =
        overlap.length;
    }

    /*
     * There is an edge case where the overlap itself
     * plus the new segment is larger than the target.
     *
     * If the overlap contains a single large paragraph,
     * we keep the paragraph intact rather than cutting it.
     */
    const finalLength =
      lengthWithSeparator(
        bufferLength,
        segment.text.length,
        2,
      );

    if (
      finalLength >
        CHUNK_TARGET_SIZE &&
      buffer.length > 0
    ) {
      /*
       * If we already have an overlap, emit it
       * before adding the new structural segment.
       *
       * This avoids accidentally creating an
       * unbounded chunk containing several large
       * structural segments.
       */
      if (
        buffer.length === 1 &&
        buffer[0].text.length >
          CHUNK_OVERLAP
      ) {
        flush();
      }
    }

    buffer.push(segment);

    bufferLength =
      lengthWithSeparator(
        bufferLength,
        segment.text.length,
        2,
      );
  }

  flush();

  return chunks.filter(
    (chunk) =>
      chunk.content.trim().length > 0,
  );
}