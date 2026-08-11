import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { FlowAiIcon } from "@/components/flowai-icon";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";
import { AgentList } from "@/components/agents/agent-list";

export default async function AgentsPage() {
  const { workspace } = await requireCurrentWorkspace();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("agents")
    .select(
      "id, workspace_id, created_by, name, description, system_prompt, status, model_name, created_at, updated_at",
    )
    .eq("workspace_id", workspace.id)
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(`Could not load agents: ${error.message}`);
  }

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <AppSidebar />
      <main className="lg:ml-64">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
          <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium text-violet-600">AI teammates</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950 sm:text-4xl">
                Agents
              </h1>
              <p className="mt-2 text-base text-zinc-500">
                Create reusable AI agents for your workspace.
              </p>
            </div>
            <Link
              href="/agents/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-800"
            >
              <FlowAiIcon name="plus" className="h-4 w-4" />
              New Agent
            </Link>
          </header>

          <AgentList initialAgents={data ?? []} />
        </div>
      </main>
    </div>
  );
}
