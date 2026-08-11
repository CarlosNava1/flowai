import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { AgentForm } from "@/components/agents/agent-form";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EditAgentPage({ params }: Props) {
  const { workspace } = await requireCurrentWorkspace();
  const { id } = await params;
  const supabase = await createClient();

  const { data: agent, error } = await supabase
    .from("agents")
    .select(
      "id, name, description, system_prompt, status, model_name",
    )
    .eq("id", id)
    .eq("workspace_id", workspace.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load agent: ${error.message}`);
  }

  if (!agent) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <AppSidebar />
      <main className="lg:ml-64">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
          <Link href="/agents" className="text-sm font-medium text-zinc-500 hover:text-zinc-900">
            ← Back to Agents
          </Link>
          <header className="mb-8 mt-5">
            <p className="text-sm font-medium text-violet-600">AI teammate</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">
              Edit agent
            </h1>
            <p className="mt-2 text-base text-zinc-500">
              Update {agent.name}&apos;s configuration.
            </p>
          </header>
          <AgentForm agent={agent} />
        </div>
      </main>
    </div>
  );
}
