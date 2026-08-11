import { AppSidebar } from "@/components/app-sidebar";
import { DocumentList } from "@/components/documents/document-list";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { documentSelectFields, toDocumentRecord, type DocumentRow } from "@/lib/documents/shared";
import { createClient } from "@/lib/supabase/server";
import type { DocumentRecord } from "@/types/document";

export default async function DocumentsPage() {
  const { workspace, user } = await requireCurrentWorkspace();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("documents")
    .select(documentSelectFields)
    .eq("workspace_id", workspace.id)
    .order("uploaded_at", { ascending: false });

  if (error) {
    throw new Error(`Could not load documents: ${error.message}`);
  }

  const documents: DocumentRecord[] = ((data ?? []) as DocumentRow[]).map((row) =>
    toDocumentRecord(row, workspace.name, user.id),
  );

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <AppSidebar />
      <main className="lg:ml-64">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
          <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium text-violet-600">Knowledge base</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950 sm:text-4xl">Documents</h1>
              <p className="mt-2 text-base text-zinc-500">Bring your company knowledge into one place</p>
            </div>
            <span className="inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 shadow-sm">
              {workspace.name}
            </span>
          </header>

          <DocumentList initialDocuments={documents} />
        </div>
      </main>
    </div>
  );
}
