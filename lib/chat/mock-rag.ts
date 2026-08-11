import type { ChatMessageSource } from "@/types/chat";
import type { SearchSimilarChunksResult } from "@/lib/documents/search";

const MAX_EXCERPT_LENGTH = 220;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function createExcerpt(content: string): string {
  const normalized = normalizeWhitespace(content);

  if (normalized.length <= MAX_EXCERPT_LENGTH) {
    return normalized;
  }

  return `${normalized.slice(0, MAX_EXCERPT_LENGTH).trimEnd()}...`;
}

function createLocation(metadata: Record<string, unknown> | null): string | null {
  if (!metadata) {
    return null;
  }

  const pageStart = typeof metadata.page_start === "number" ? metadata.page_start : null;
  const pageEnd = typeof metadata.page_end === "number" ? metadata.page_end : null;

  if (pageStart && pageEnd) {
    return pageStart === pageEnd ? `Page ${pageStart}` : `Pages ${pageStart}-${pageEnd}`;
  }

  const pages = Array.isArray(metadata.pages)
    ? metadata.pages.filter((value): value is number => typeof value === "number")
    : [];

  if (pages.length === 1) {
    return `Page ${pages[0]}`;
  }

  if (pages.length > 1) {
    const minPage = Math.min(...pages);
    const maxPage = Math.max(...pages);
    return minPage === maxPage ? `Page ${minPage}` : `Pages ${minPage}-${maxPage}`;
  }

  const chunkIndex = typeof metadata.chunk_index === "number" ? metadata.chunk_index : null;

  if (chunkIndex !== null) {
    return `Chunk ${chunkIndex + 1}`;
  }

  return null;
}

function toChatSource(source: SearchSimilarChunksResult): ChatMessageSource {
  return {
    documentId: source.documentId,
    documentName: source.documentName,
    chunkId: source.chunkId,
    similarity: source.similarity,
    metadata: source.metadata,
    location: createLocation(source.metadata),
  };
}

export function generateMockRagResponse(
  query: string,
  retrievedChunks: SearchSimilarChunksResult[],
): { content: string; sources: ChatMessageSource[] } {
  const normalizedQuery = query.trim();

  if (retrievedChunks.length === 0) {
    return {
      content:
        "No encontre informacion relevante en los documentos disponibles para esta pregunta.",
      sources: [],
    };
  }

  const excerpts = retrievedChunks
    .slice(0, 3)
    .map((chunk, index) => `${index + 1}. "${createExcerpt(chunk.content)}"`)
    .join("\n");

  const content = [
    `Encontre informacion relevante en tus documentos para: "${normalizedQuery}".`,
    "",
    "Extractos recuperados:",
    excerpts,
    "",
    "Revisa Sources para abrir el documento y confirmar el contexto completo.",
  ].join("\n");

  return {
    content,
    sources: retrievedChunks.map(toChatSource),
  };
}
