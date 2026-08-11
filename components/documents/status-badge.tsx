import type { DocumentStatus } from "@/types/document";

type StatusBadgeProps = {
  status: DocumentStatus;
};

const styles: Record<DocumentStatus, string> = {
  queued: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200",
  processing: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200",
  ready: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
  failed: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200",
};

const labels: Record<DocumentStatus, string> = {
  queued: "Queued",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
