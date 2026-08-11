import type { DocumentRecord } from "@/types/document";
import { StatusBadge } from "@/components/documents/status-badge";


function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

type DocumentCardProps = {
  document: DocumentRecord;
  onDelete: (id: string) => void;
  onRetry: (id: string) => void;
};

const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function DocumentCard({ document, onDelete, onRetry }: DocumentCardProps) {
  const uploadedDate = new Date(document.uploadedAt);

  return (
    <div className="grid gap-4 border-b border-zinc-200 px-4 py-4 last:border-b-0 sm:px-5 lg:grid-cols-[1.7fr_0.8fr_0.8fr_0.9fr_0.9fr_0.9fr_auto] lg:items-center">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-100 text-xs font-semibold text-zinc-700 uppercase">
            {document.extension}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-zinc-900">{document.name}</p>
            {document.errorMessage && document.status === "failed" ? (
              <p className="mt-1 text-xs text-rose-600">{document.errorMessage}</p>
            ) : null}
          </div>
        </div>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-400">Type</p>
        <p className="mt-1 text-sm font-medium text-zinc-700">{document.type.toUpperCase()}</p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-400">Size</p>
        <p className="mt-1 text-sm font-medium text-zinc-700">{formatBytes(document.sizeBytes)}</p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-400">Uploaded</p>
        <p className="mt-1 text-sm font-medium text-zinc-700">{dateFormatter.format(uploadedDate)}</p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-400">Workspace</p>
        <p className="mt-1 text-sm font-medium text-zinc-700">{document.workspaceName}</p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-400">Status</p>
        <div className="mt-2">
          <StatusBadge status={document.status} />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 lg:justify-self-end">
        {document.status === "ready" ? (
          <a
            href={`/api/documents/${document.id}/download`}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
          >
            Download
          </a>
        ) : null}
        {document.status === "failed" ? (
          <button
            type="button"
            onClick={() => onRetry(document.id)}
            className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 transition hover:border-violet-300 hover:bg-violet-100"
          >
            Retry
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onDelete(document.id)}
          className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
