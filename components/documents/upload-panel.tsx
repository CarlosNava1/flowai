"use client";

import { ChangeEvent, DragEvent, useRef, useState } from "react";
import { FlowAiIcon } from "@/components/flowai-icon";


function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

type UploadPanelProps = {
  onUpload: (file: File) => Promise<void>;
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["pdf", "docx", "csv", "txt"];

export function UploadPanel({ onUpload }: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const validateFile = (file: File): string | null => {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      return "Unsupported file type. Please upload a PDF, DOCX, TXT, or CSV file.";
    }

    if (file.size > MAX_FILE_SIZE) {
      return "The file exceeds the 20 MB limit.";
    }

    return null;
  };

  const handleFileSelection = (file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const validationError = validateFile(file);

    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      return;
    }

    setError(null);
    setSelectedFile(file);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    handleFileSelection(file);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    handleFileSelection(file);
  };

  const handleConfirm = async () => {
    if (!selectedFile) {
      return;
    }

    await onUpload(selectedFile);
    setSelectedFile(null);
    setError(null);
  };

  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-950">Upload document</h3>
          <p className="mt-1 text-sm text-zinc-500">Add knowledge to your workspace.</p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
        >
          <FlowAiIcon name="plus" className="h-4 w-4" />
          Select file
        </button>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`mt-4 rounded-2xl border border-dashed p-5 text-center transition ${isDragging ? "border-violet-300 bg-violet-50" : "border-zinc-200 bg-zinc-50"}`}
      >
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-zinc-600 shadow-sm">
          <FlowAiIcon name="document" className="h-5 w-5" />
        </div>
        <p className="mt-4 text-sm font-medium text-zinc-700">Drag and drop a file here</p>
        <p className="mt-1 text-xs text-zinc-500">or click “Select file” to upload</p>
        <input ref={inputRef} type="file" className="hidden" onChange={handleInputChange} />
      </div>

      {selectedFile ? (
        <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-zinc-900">{selectedFile.name}</p>
              <p className="mt-1 text-xs text-zinc-500">{formatBytes(selectedFile.size)} • {selectedFile.type || "unknown"}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
            >
              Cancel
            </button>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => void handleConfirm()}
              className="rounded-xl bg-[#242429] px-3 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
            >
              Confirm upload
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
    </div>
  );
}
