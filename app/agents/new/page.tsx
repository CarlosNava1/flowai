import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { AgentForm } from "@/components/agents/agent-form";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";

export default async function NewAgentPage() {
  await requireCurrentWorkspace();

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
              Create an agent
            </h1>
            <p className="mt-2 text-base text-zinc-500">
              Define the instructions and configuration for your agent.
            </p>
          </header>
          <AgentForm />
        </div>
      </main>
    </div>
  );
}
