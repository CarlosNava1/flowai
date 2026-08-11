"use client";

import { useMemo, useState } from "react";
import { DocumentCard } from "@/components/documents/document-card";
import { UploadPanel } from "@/components/documents/upload-panel";
import { documentService } from "@/lib/documents/document-service";
import { isTerminalDocumentStatus } from "@/lib/documents/shared";
import type { DocumentFilter, DocumentRecord } from "@/types/document";


function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;

  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

const filters: { value: DocumentFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ready", label: "Ready" },
  { value: "processing", label: "Processing" },
  { value: "failed", label: "Failed" },
];

type DocumentListProps = {
  initialDocuments: DocumentRecord[];
};

export function DocumentList({ initialDocuments }: DocumentListProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments);
  const [filter, setFilter] = useState<DocumentFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const summary = useMemo(() => {
    const total = documents.length;
    const ready = documents.filter((document) => document.status === "ready").length;
    const processing = documents.filter((document) => document.status === "processing").length;
    const storage = documents.reduce((sum, document) => sum + document.sizeBytes, 0);

    return { total, ready, processing, storage };
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    if (filter === "all") return documents;
    return documents.filter((document) => document.status === filter);
  }, [documents, filter]);

  const upsertDocument = (nextDocument: DocumentRecord) => {
    setDocuments((current) => {
      const existingIndex = current.findIndex((document) => document.id === nextDocument.id);

      if (existingIndex === -1) {
        return [nextDocument, ...current];
      }

      return current.map((document) =>
        document.id === nextDocument.id ? nextDocument : document,
      );
    });
  };

  const pollDocumentStatus = async (documentId: string) => {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, attempt === 0 ? 700 : 1200));

      const updated = await documentService.getDocumentById(documentId);

      if (!updated) {
        return;
      }

      upsertDocument(updated);

      if (isTerminalDocumentStatus(updated.status)) {
        return;
      }
    }
  };

  const handleUpload = async (file: File) => {
    setError(null);
    setIsUploading(true);

    try {
      const uploadedDocument = await documentService.uploadDocument(file);
      upsertDocument(uploadedDocument);
      void pollDocumentStatus(uploadedDocument.id);
    } catch (serviceError) {
      setError(serviceError instanceof Error ? serviceError.message : "Could not upload the document.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    const documentToDelete = documents.find((document) => document.id === id);

    if (!documentToDelete) return;

    const confirmed = window.confirm(`Delete ${documentToDelete.name}?`);

    if (!confirmed) {
      return;
    }

    try {
      await documentService.deleteDocument(id);
      setDocuments((current) => current.filter((document) => document.id !== id));
    } catch (serviceError) {
      setError(serviceError instanceof Error ? serviceError.message : "Could not delete the document.");
    }
  };

  const handleRetry = async (id: string) => {
    setError(null);

    try {
      const updated = await documentService.retryDocument(id);

      if (!updated) {
        return;
      }

      upsertDocument(updated);
      void pollDocumentStatus(id);
    } catch (serviceError) {
      setError(serviceError instanceof Error ? serviceError.message : "Could not retry the document.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-400">Total documents</p>
          <p className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">{summary.total}</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-400">Ready</p>
          <p className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">{summary.ready}</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-400">Processing</p>
          <p className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">{summary.processing}</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-400">Storage used</p>
          <p className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">{formatBytes(summary.storage)}</p>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <UploadPanel onUpload={handleUpload} />

      {isUploading ? (
        <p className="text-xs text-zinc-400">Uploading document to secure storage...</p>
      ) : null}

      <section className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="flex flex-col gap-4 border-b border-zinc-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h3 className="text-base font-semibold text-zinc-950">Documents</h3>
            <p className="mt-1 text-sm text-zinc-500">Your company knowledge library.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${filter === item.value ? "bg-zinc-950 text-white" : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="hidden border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-400 lg:grid lg:grid-cols-[1.7fr_0.8fr_0.8fr_0.9fr_0.9fr_0.9fr_auto] lg:gap-4 lg:px-5">
          <span>Document</span>
          <span>Type</span>
          <span>Size</span>
          <span>Uploaded</span>
          <span>Workspace</span>
          <span>Status</span>
          <span className="text-right">Actions</span>
        </div>

        {filteredDocuments.length === 0 ? (
          <div className="px-4 py-10 text-center sm:px-5">
            <p className="text-sm font-medium text-zinc-700">No documents match this filter.</p>
          </div>
        ) : (
          filteredDocuments.map((document) => (
            <DocumentCard key={document.id} document={document} onDelete={handleDelete} onRetry={handleRetry} />
          ))
        )}
      </section>
    </div>
  );
}
