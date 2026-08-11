import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWorkspace, type CurrentWorkspaceContext } from "@/lib/auth/current-workspace";
import { embedChunksForDocument } from "@/lib/documents/embedding-sync";
import {
  buildStructuralChunks,
  CHUNK_MAX_SIZE,
  CHUNK_OVERLAP,
  CHUNK_TARGET_SIZE,
  type TextSegment,
} from "@/lib/documents/chunking";
import {
  createSafeFileName,
  documentSelectFields,
  getDocumentTypeFromFile,
  toDocumentRecord,
  type DocumentRow,
} from "@/lib/documents/shared";
import type { DocumentRecord } from "@/types/document";

const DOCUMENTS_BUCKET = "documents";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type DocumentApiContext = CurrentWorkspaceContext & {
  supabase: SupabaseServerClient;
};

type ExtractedDocument = {
  segments: TextSegment[];
  metadata: Record<string, unknown>;
};

type ChunkRow = {
  workspace_id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  metadata: Record<string, unknown>;
};

class UnsupportedDocumentTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedDocumentTypeError";
  }
}

function createDocumentErrorResponse(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

function normalizeText(input: string): string {
  const withoutBom = input.replace(/^\uFEFF/, "");
  const normalizedNewlines = withoutBom.replace(/\r\n?/g, "\n");
  const normalizedWhitespace = normalizedNewlines
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .join("\n");

  return normalizedWhitespace.replace(/\n{3,}/g, "\n\n").trim();
}

function decodeText(buffer: ArrayBuffer): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}

// Builds the ordered list of atomic segments (one per page block, paragraph,
// CSV row, or TXT block) that the structural chunker packs into chunks.
// Each segment is normalized individually so structure survives chunking.
function toSegments(rawSegments: Array<{ text: string; metadata: Record<string, unknown> }>): TextSegment[] {
  return rawSegments
    .map((segment) => ({ text: normalizeText(segment.text), metadata: segment.metadata }))
    .filter((segment) => segment.text.length > 0);
}

type UnpdfPageJson = {
  number: number;
  elements?: unknown[];
};

type UnpdfDocumentJson = {
  pages?: UnpdfPageJson[];
};

// Walks the arbitrary block/inline JSON tree returned by toJson() and
// collects every "text" leaf, regardless of element type (paragraph,
// heading, list, table, ...).
function collectUnpdfText(node: unknown, out: string[]): void {
  if (Array.isArray(node)) {
    node.forEach((item) => collectUnpdfText(item, out));
    return;
  }

  if (!node || typeof node !== "object") {
    return;
  }

  const record = node as Record<string, unknown>;

  if (typeof record.text === "string" && record.text.length > 0) {
    out.push(record.text);
  }

  if (Array.isArray(record.content)) collectUnpdfText(record.content, out);
  if (Array.isArray(record.elements)) collectUnpdfText(record.elements, out);
  if (Array.isArray(record.cells)) collectUnpdfText(record.cells, out);
  if (Array.isArray(record.rows)) collectUnpdfText(record.rows, out);
}

// One segment per structural block (paragraph/heading/code line/...) within
// a page, so unrelated blocks are never fused together by the chunker.
function extractUnpdfPageBlocks(page: UnpdfPageJson): string[] {
  return (page.elements ?? [])
    .map((element) => {
      const out: string[] = [];
      collectUnpdfText(element, out);
      return out.join(" ").replace(/[ \t]+/g, " ").trim();
    })
    .filter(Boolean);
}

// PDF text extraction runs entirely server-side via a WASM-based parser
// (no browser worker, no .next-relative worker file to resolve).
async function pdfToKnowledgeText(fileBuffer: ArrayBuffer): Promise<ExtractedDocument> {
  const unpdf = await import("@iyulab/unpdf");
  const options = new unpdf.ParseOptions().lenient();
  const document = unpdf.parseWithOptions(new Uint8Array(fileBuffer), options);

  try {
    const pageCount = document.pageCount();
    const parsed = JSON.parse(document.toJson()) as UnpdfDocumentJson;
    const pages = parsed.pages ?? [];

    const rawSegments = pages.flatMap((page) =>
      extractUnpdfPageBlocks(page).map((block) => ({ text: block, metadata: { page: page.number } })),
    );

    let isScanPdf = false;
    let pagesIncomplete = false;

    try {
      const quality = JSON.parse(document.extractionQuality()) as {
        is_scan_pdf?: boolean;
        pages_incomplete?: boolean;
      };
      isScanPdf = Boolean(quality.is_scan_pdf);
      pagesIncomplete = Boolean(quality.pages_incomplete);
    } catch {
      // Extraction quality diagnostics are optional; ignore if unavailable.
    }

    return {
      segments: toSegments(rawSegments),
      metadata: {
        extractor: "pdf-unpdf-v2",
        page_count: pageCount,
        is_scan_pdf: isScanPdf,
        pages_incomplete: pagesIncomplete,
      },
    };
  } finally {
    document.free();
  }
}

async function docxToKnowledgeText(fileBuffer: ArrayBuffer): Promise<ExtractedDocument> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer: Buffer.from(fileBuffer) });
  const paragraphs = result.value
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}|\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const rawSegments = paragraphs.map((paragraph, index) => ({
    text: paragraph,
    metadata: { paragraph: index + 1 },
  }));

  return {
    segments: toSegments(rawSegments),
    metadata: {
      extractor: "docx-v2",
      paragraph_count: paragraphs.length,
      messages: result.messages.map((message) => message.message),
    },
  };
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      const nextCharacter = line[index + 1];

      if (inQuotes && nextCharacter === '"') {
        current += '"';
        index += 1;
        continue;
      }

      inQuotes = !inQuotes;
      continue;
    }

    if (character === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }

    current += character;
  }

  cells.push(current.trim());
  return cells;
}

function csvToKnowledgeText(rawCsv: string): ExtractedDocument {
  const lines = rawCsv
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      segments: [],
      metadata: { extractor: "csv-v2", rows: 0, columns: 0 },
    };
  }

  const rows = lines.map(parseCsvLine);
  const header = rows[0];
  const hasHeader = header.length > 1 && header.every((cell) => cell.length > 0);
  const contentRows = hasHeader ? rows.slice(1) : rows;

  const renderedRows = contentRows.map((row, rowIndex) => {
    if (hasHeader) {
      const pairs = row
        .map((value, columnIndex) => {
          const columnName = header[columnIndex] || `column_${columnIndex + 1}`;
          return `${columnName}: ${value}`;
        })
        .filter((value) => !value.endsWith(": "));

      return `Row ${rowIndex + 1}: ${pairs.join(" | ")}`;
    }

    return `Row ${rowIndex + 1}: ${row.join(" | ")}`;
  });

  const rawSegments = renderedRows.map((row, index) => ({ text: row, metadata: { row: index + 1 } }));

  return {
    segments: toSegments(rawSegments),
    metadata: {
      extractor: "csv-v2",
      rows: contentRows.length,
      columns: Math.max(...rows.map((row) => row.length)),
      hasHeader,
    },
  };
}

function splitIntoTextBlocks(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
}

function getProcessingFailureMessage(error: unknown): string {
  if (error instanceof UnsupportedDocumentTypeError) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "The document could not be processed.";
}

async function updateDocumentStatus(
  context: DocumentApiContext,
  documentId: string,
  values: Partial<Pick<DocumentRow, "status" | "checksum" | "error_message">> & {
    metadata?: Record<string, unknown>;
  },
) {
  const { error } = await context.supabase
    .from("documents")
    .update(values)
    .eq("id", documentId)
    .eq("workspace_id", context.workspace.id);

  if (error) {
    throw new Error(error.message);
  }
}

async function extractDocumentText(document: DocumentRow, fileBuffer: ArrayBuffer): Promise<ExtractedDocument> {
  if (document.document_type === "txt") {
    const text = normalizeText(decodeText(fileBuffer));
    const blocks = splitIntoTextBlocks(text);
    const rawSegments = blocks.map((block, index) => ({ text: block, metadata: { paragraph: index + 1 } }));

    return {
      segments: toSegments(rawSegments),
      metadata: { extractor: "txt-v2" },
    };
  }

  if (document.document_type === "csv") {
    return csvToKnowledgeText(decodeText(fileBuffer));
  }

  if (document.document_type === "pdf") {
    return pdfToKnowledgeText(fileBuffer);
  }

  if (document.document_type === "docx") {
    return docxToKnowledgeText(fileBuffer);
  }

  throw new UnsupportedDocumentTypeError(
    `.${document.file_extension || "file"} is not supported yet. FlowAI currently processes TXT, CSV, PDF, and DOCX documents only.`,
  );
}

async function clearDocumentChunks(context: DocumentApiContext, documentId: string) {
  const { error } = await context.supabase
    .from("document_chunks")
    .delete()
    .eq("document_id", documentId)
    .eq("workspace_id", context.workspace.id);

  if (error) {
    throw new Error(error.message);
  }
}

async function insertDocumentChunks(
  context: DocumentApiContext,
  document: DocumentRow,
  extracted: ExtractedDocument,
) {
  const structuralChunks = buildStructuralChunks(extracted.segments);

  if (structuralChunks.length === 0) {
    throw new Error("The document does not contain enough text to index.");
  }

  const rows: ChunkRow[] = structuralChunks.map((chunk, chunkIndex) => ({
    workspace_id: context.workspace.id,
    document_id: document.id,
    chunk_index: chunkIndex,
    content: chunk.content,
    metadata: {
      ...extracted.metadata,
      ...chunk.metadata,
      chunk_index: chunkIndex,
      chunk_strategy: "structural-segment-v1",
      chunk_target_size: CHUNK_TARGET_SIZE,
      chunk_max_size: CHUNK_MAX_SIZE,
      chunk_overlap: CHUNK_OVERLAP,
    },
  }));

  const { error } = await context.supabase.from("document_chunks").insert(rows);

  if (error) {
    throw new Error(error.message);
  }

  return rows.length;
}

export async function getDocumentApiContext(): Promise<DocumentApiContext | null> {
  const context = await getCurrentWorkspace();

  if (!context) {
    return null;
  }

  const supabase = await createClient();
  return { ...context, supabase };
}

export async function getDocumentRowById(
  context: DocumentApiContext,
  documentId: string,
): Promise<DocumentRow | null> {
  const { data, error } = await context.supabase
    .from("documents")
    .select(documentSelectFields)
    .eq("id", documentId)
    .eq("workspace_id", context.workspace.id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return (data as DocumentRow | null) ?? null;
}

export function createDocumentApiRecord(context: DocumentApiContext, row: DocumentRow): DocumentRecord {
  return toDocumentRecord(row, context.workspace.name, context.user.id);
}

export async function createQueuedDocument(
  context: DocumentApiContext,
  file: File,
): Promise<{ row: DocumentRow; record: DocumentRecord }> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const documentType = getDocumentTypeFromFile(file.name);
  const documentId = crypto.randomUUID();
  const safeName = createSafeFileName(file.name);
  const storagePath = `${context.workspace.id}/${documentId}/${safeName}`;

  const { data, error } = await context.supabase
    .from("documents")
    .insert({
      id: documentId,
      workspace_id: context.workspace.id,
      uploaded_by: context.user.id,
      name: file.name,
      original_name: file.name,
      storage_path: storagePath,
      mime_type: file.type || "application/octet-stream",
      file_extension: extension,
      file_size_bytes: file.size,
      document_type: documentType,
      status: "queued",
      metadata: {
        source: "documents-api",
        ingestion: "queued",
      },
    })
    .select(documentSelectFields)
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not create the document record.");
  }

  const row = data as DocumentRow;
  return { row, record: createDocumentApiRecord(context, row) };
}

export async function uploadDocumentObject(context: DocumentApiContext, row: DocumentRow, file: File) {
  const { error } = await context.supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(row.storage_path, file, {
      cacheControl: "3600",
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (error) {
    const { error: cleanupError } = await context.supabase
      .from("documents")
      .delete()
      .eq("id", row.id)
      .eq("workspace_id", context.workspace.id);

    if (cleanupError) {
      console.error("Failed to clean up document record after storage upload failure", cleanupError);
    }

    throw new Error(error.message);
  }
}

export async function processDocumentInBackground(context: DocumentApiContext, documentId: string) {
  const document = await getDocumentRowById(context, documentId);

  if (!document) {
    return;
  }

  try {
    await updateDocumentStatus(context, document.id, {
      status: "processing",
      error_message: null,
      checksum: null,
      metadata: { source: "documents-api", ingestion: "processing" },
    });

    await clearDocumentChunks(context, document.id);

    const { data, error } = await context.supabase.storage
      .from(DOCUMENTS_BUCKET)
      .download(document.storage_path);

    if (error || !data) {
      throw new Error(error?.message ?? "The uploaded file could not be retrieved from storage.");
    }

    const fileBuffer = await data.arrayBuffer();
    const checksum = createHash("sha256").update(Buffer.from(fileBuffer)).digest("hex");
    const extracted = await extractDocumentText(document, fileBuffer);

    if (extracted.segments.length === 0) {
      throw new Error("The document does not contain readable text.");
    }

    const chunkCount = await insertDocumentChunks(context, document, extracted);

    // Chunks exist at this point; generate their embeddings before the
    // document can be considered ready. A failure here must not leave the
    // document falsely marked as ready.
    let embeddingResult;

    try {
      embeddingResult = await embedChunksForDocument(context.supabase, context.workspace.id, document.id);
    } catch (embeddingError) {
      throw new Error(
        `Content was extracted, but embeddings could not be generated: ${
          embeddingError instanceof Error ? embeddingError.message : "Unknown indexing error."
        }`,
      );
    }

    await updateDocumentStatus(context, document.id, {
      status: "ready",
      checksum,
      error_message: null,
      metadata: {
        ...extracted.metadata,
        source: "documents-api",
        ingestion: "ready",
        chunk_count: chunkCount,
        text_length: extracted.segments.reduce((sum, segment) => sum + segment.text.length, 0),
        embedding_provider: embeddingResult.provider,
        embedded_chunk_count: embeddingResult.chunkCount,
      },
    });
  } catch (error) {
    console.error("Document processing failed", error);

    try {
      await updateDocumentStatus(context, document.id, {
        status: "failed",
        error_message: getProcessingFailureMessage(error),
        metadata: {
          source: "documents-api",
          ingestion: "failed",
        },
      });
    } catch (updateError) {
      console.error("Failed to mark document as failed", updateError);
    }
  }
}

export async function deleteDocumentAndObject(context: DocumentApiContext, documentId: string) {
  const document = await getDocumentRowById(context, documentId);

  if (!document) {
    return null;
  }

  const { error: storageError } = await context.supabase.storage
    .from(DOCUMENTS_BUCKET)
    .remove([document.storage_path]);

  if (storageError) {
    throw new Error(storageError.message);
  }

  const { error: deleteError } = await context.supabase
    .from("documents")
    .delete()
    .eq("id", document.id)
    .eq("workspace_id", context.workspace.id);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  return document;
}

export async function retryDocumentProcessing(context: DocumentApiContext, documentId: string) {
  const document = await getDocumentRowById(context, documentId);

  if (!document) {
    throw new Error("Document not found.");
  }

  if (document.status !== "failed") {
    throw new Error("Only failed documents can be retried.");
  }

  const { data, error } = await context.supabase
    .from("documents")
    .update({
      status: "processing",
      error_message: null,
      checksum: null,
      metadata: {
        source: "documents-api",
        ingestion: "retrying",
      },
    })
    .eq("id", document.id)
    .eq("workspace_id", context.workspace.id)
    .select(documentSelectFields)
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not retry the document.");
  }

  const row = data as DocumentRow;
  return { row, record: createDocumentApiRecord(context, row) };
}

export async function createSignedDocumentUrl(context: DocumentApiContext, documentId: string) {
  const document = await getDocumentRowById(context, documentId);

  if (!document) {
    throw new Error("Document not found.");
  }

  const { data, error } = await context.supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(document.storage_path, 60, {
      download: document.original_name,
    });

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Could not create the download URL.");
  }

  return data.signedUrl;
}

export { createDocumentErrorResponse };