import type { DocumentRecord } from "@/types/document";

export const mockDocuments: DocumentRecord[] = [
  {
    id: "doc-1",
    name: "Q4-Strategic-Plan.pdf",
    originalName: "Q4-Strategic-Plan.pdf",
    mimeType: "application/pdf",
    extension: "pdf",
    type: "pdf",
    sizeBytes: 2_450_000,
    uploadedAt: "2026-08-07T09:15:00.000Z",
    updatedAt: "2026-08-07T09:15:00.000Z",
    status: "ready",
    workspaceId: "workspace-carlos",
    workspaceName: "My Workspace",
    uploadedBy: "Carlos",
    storageKey: "workspace-carlos/q4-strategic-plan.pdf",
  },
  {
    id: "doc-2",
    name: "Partnership-Agreement.docx",
    originalName: "Partnership-Agreement.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extension: "docx",
    type: "docx",
    sizeBytes: 1_180_000,
    uploadedAt: "2026-08-07T10:40:00.000Z",
    updatedAt: "2026-08-07T10:40:00.000Z",
    status: "processing",
    workspaceId: "workspace-carlos",
    workspaceName: "My Workspace",
    uploadedBy: "Carlos",
    storageKey: "workspace-carlos/partnership-agreement.docx",
  },
  {
    id: "doc-3",
    name: "customer-activity.csv",
    originalName: "customer-activity.csv",
    mimeType: "text/csv",
    extension: "csv",
    type: "csv",
    sizeBytes: 540_000,
    uploadedAt: "2026-08-06T14:10:00.000Z",
    updatedAt: "2026-08-06T14:10:00.000Z",
    status: "ready",
    workspaceId: "workspace-carlos",
    workspaceName: "My Workspace",
    uploadedBy: "Carlos",
    storageKey: "workspace-carlos/customer-activity.csv",
  },
  {
    id: "doc-4",
    name: "Roadmap-Review.pptx",
    originalName: "Roadmap-Review.pptx",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: "pptx",
    type: "pptx",
    sizeBytes: 3_200_000,
    uploadedAt: "2026-08-05T16:22:00.000Z",
    updatedAt: "2026-08-05T16:22:00.000Z",
    status: "ready",
    workspaceId: "workspace-carlos",
    workspaceName: "My Workspace",
    uploadedBy: "Carlos",
    storageKey: "workspace-carlos/roadmap-review.pptx",
  },
  {
    id: "doc-5",
    name: "Team-Notes.txt",
    originalName: "Team-Notes.txt",
    mimeType: "text/plain",
    extension: "txt",
    type: "txt",
    sizeBytes: 84_000,
    uploadedAt: "2026-08-04T08:05:00.000Z",
    updatedAt: "2026-08-04T08:05:00.000Z",
    status: "failed",
    workspaceId: "workspace-carlos",
    workspaceName: "My Workspace",
    uploadedBy: "Carlos",
    storageKey: "workspace-carlos/team-notes.txt",
    errorMessage: "The content could not be indexed. Please retry.",
  },
  {
    id: "doc-6",
    name: "handoff-brief.pdf",
    originalName: "handoff-brief.pdf",
    mimeType: "application/pdf",
    extension: "pdf",
    type: "pdf",
    sizeBytes: 1_620_000,
    uploadedAt: "2026-08-03T12:00:00.000Z",
    updatedAt: "2026-08-03T12:00:00.000Z",
    status: "ready",
    workspaceId: "workspace-carlos",
    workspaceName: "My Workspace",
    uploadedBy: "Carlos",
    storageKey: "workspace-carlos/handoff-brief.pdf",
  },
];

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;

  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function getDocumentTypeFromFile(fileName: string): DocumentRecord["type"] {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (["pdf"].includes(extension)) return "pdf";
  if (["doc", "docx"].includes(extension)) return "docx";
  if (["csv"].includes(extension)) return "csv";
  if (["ppt", "pptx"].includes(extension)) return "pptx";
  if (["txt"].includes(extension)) return "txt";
  if (["png", "jpg", "jpeg", "webp"].includes(extension)) return "image";

  return "other";
}
