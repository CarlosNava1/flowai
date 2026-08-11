export type DocumentStatus = "queued" | "processing" | "ready" | "failed";
export type DocumentType = "pdf" | "docx" | "csv" | "pptx" | "txt" | "image" | "other";
export type DocumentFilter = "all" | "ready" | "processing" | "failed";

export type DocumentRecord = {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  extension: string;
  type: DocumentType;
  sizeBytes: number;
  uploadedAt: string;
  updatedAt: string;
  status: DocumentStatus;
  workspaceId: string;
  workspaceName: string;
  uploadedBy: string;
  storageKey: string;
  errorMessage?: string;
};
