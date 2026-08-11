import type { DocumentRecord, DocumentStatus } from "@/types/document";

export type DocumentRow = {
  id: string;
  workspace_id: string;
  uploaded_by: string;
  name: string;
  original_name: string;
  storage_path: string;
  mime_type: string;
  file_extension: string;
  file_size_bytes: number;
  document_type: DocumentRecord["type"];
  status: DocumentStatus;
  checksum: string | null;
  uploaded_at: string;
  updated_at: string;
  error_message: string | null;
};

export const documentSelectFields =
  "id, workspace_id, uploaded_by, name, original_name, storage_path, mime_type, file_extension, file_size_bytes, document_type, status, checksum, uploaded_at, updated_at, error_message";

export function getDocumentTypeFromFile(fileName: string): DocumentRecord["type"] {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (extension === "pdf") return "pdf";
  if (["doc", "docx"].includes(extension)) return "docx";
  if (extension === "csv") return "csv";
  if (["ppt", "pptx"].includes(extension)) return "pptx";
  if (extension === "txt") return "txt";
  if (["png", "jpg", "jpeg", "webp"].includes(extension)) return "image";

  return "other";
}

export function createSafeFileName(fileName: string): string {
  const normalized = fileName.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const safeName = normalized.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

  return safeName || "document";
}

export function toDocumentRecord(
  row: DocumentRow,
  workspaceName: string,
  currentUserId?: string,
): DocumentRecord {
  return {
    id: row.id,
    name: row.name,
    originalName: row.original_name,
    mimeType: row.mime_type,
    extension: row.file_extension,
    type: row.document_type,
    sizeBytes: Number(row.file_size_bytes),
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at,
    status: row.status,
    workspaceId: row.workspace_id,
    workspaceName,
    uploadedBy: currentUserId && row.uploaded_by === currentUserId ? "You" : row.uploaded_by,
    storageKey: row.storage_path,
    errorMessage: row.error_message ?? undefined,
  };
}

export function isTerminalDocumentStatus(status: DocumentStatus): boolean {
  return status === "ready" || status === "failed";
}