import type { DocumentRecord } from "@/types/document";

export interface DocumentServiceInterface {
  uploadDocument: (file: File) => Promise<DocumentRecord>;
  deleteDocument: (id: string) => Promise<void>;
  getDocumentById: (id: string) => Promise<DocumentRecord | null>;
  retryDocument: (id: string) => Promise<DocumentRecord | null>;
}

type DocumentApiPayload = {
  document?: DocumentRecord;
  error?: string;
};

async function readPayload(response: Response): Promise<DocumentApiPayload> {
  const payload = (await response.json().catch(() => null)) as DocumentApiPayload | null;

  if (!response.ok) {
    throw new Error(payload?.error ?? "Documents request failed.");
  }

  return payload ?? {};
}

async function uploadDocument(file: File): Promise<DocumentRecord> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/documents/upload", {
    method: "POST",
    body: formData,
  });

  const payload = await readPayload(response);

  if (!payload.document) {
    throw new Error("Could not upload the document.");
  }

  return payload.document;
}

async function deleteDocument(id: string): Promise<void> {
  const response = await fetch(`/api/documents/${id}`, {
    method: "DELETE",
  });

  await readPayload(response);
}

async function getDocumentById(id: string): Promise<DocumentRecord | null> {
  const response = await fetch(`/api/documents/${id}`, {
    method: "GET",
    cache: "no-store",
  });

  if (response.status === 404) {
    return null;
  }

  const payload = await readPayload(response);
  return payload.document ?? null;
}

async function retryDocument(id: string): Promise<DocumentRecord | null> {
  const response = await fetch(`/api/documents/${id}/retry`, {
    method: "POST",
  });

  const payload = await readPayload(response);

  if (!payload.document) {
    return null;
  }

  return payload.document;
}

export const documentService: DocumentServiceInterface = {
  uploadDocument,
  deleteDocument,
  getDocumentById,
  retryDocument,
};
