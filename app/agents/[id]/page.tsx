 import Link from "next/link";
import { notFound } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { AgentForm } from "@/components/agents/agent-form";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

type AgentStatus =
  | "draft"
  | "active"
  | "paused"
  | "archived";

export default async function AgentPage({
  params,
}: Props) {
  const { workspace } =
    await requireCurrentWorkspace();

  const { id } = await params;

  const supabase =
    await createClient();

  const {
    data: agent,
    error,
  } = await supabase
    .from("agents")
    .select(
      `
        id,
        name,
        description,
        system_prompt,
        status,
        model_name,
        created_at,
        updated_at
      `,
    )
    .eq("id", id)
    .eq(
      "workspace_id",
      workspace.id,
    )
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not load agent: ${error.message}`,
    );
  }

  if (!agent) {
    notFound();
  }

  const status =
    agent.status as AgentStatus;

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <AppSidebar />

      <main className="lg:ml-64">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12">

          <div className="mb-8">
            <Link
              href="/agents"
              className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900"
            >
              ← Back to Agents
            </Link>
          </div>

          <header className="mb-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">

              <div>
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-50 text-lg">
                    🤖
                  </span>

                  <div>
                    <p className="text-sm font-medium text-violet-600">
                      AI teammate
                    </p>

                    <h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">
                      {agent.name}
                    </h1>
                  </div>
                </div>

                <p className="mt-4 max-w-2xl text-base leading-7 text-zinc-500">
                  {agent.description ||
                    "Your AI teammate for your workspace."}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-medium capitalize text-zinc-600">
                  {status}
                </span>

                <span className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-500">
                  {agent.model_name}
                </span>
              </div>

            </div>
          </header>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">

            {/* CHAT PREVIEW */}

            <section className="rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">

              <div className="border-b border-zinc-100 px-6 py-5">
                <h2 className="font-semibold text-zinc-900">
                  Start a conversation
                </h2>

                <p className="mt-1 text-sm text-zinc-500">
                  Ask {agent.name} anything
                  about your workspace.
                </p>
              </div>

              <div className="flex min-h-[420px] flex-col">

                <div className="flex flex-1 items-center justify-center px-6 py-12">

                  <div className="max-w-md text-center">

                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-zinc-100 text-2xl">
                      ✨
                    </div>

                    <h3 className="mt-5 text-lg font-semibold text-zinc-900">
                      Talk to {agent.name}
                    </h3>

                    <p className="mt-2 text-sm leading-6 text-zinc-500">
                      This agent will use its
                      own instructions, your
                      workspace knowledge and
                      DeepSeek to answer your
                      questions.
                    </p>

                    {/* ALWAYS ALLOW OPENING CHAT */}

                    <div className="mt-6">
                      <Link
                        href={`/agents/${agent.id}/chat`}
                        className="inline-flex items-center rounded-xl bg-zinc-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-zinc-800"
                      >
                        Start conversation
                      </Link>
                    </div>

                  </div>

                </div>

              </div>
            </section>

            {/* SIDEBAR */}

            <aside className="space-y-6">

              {/* CONFIGURATION */}

              <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">

                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold text-zinc-900">
                      Configuration
                    </h2>

                    <p className="mt-1 text-xs text-zinc-500">
                      Agent behavior
                    </p>
                  </div>
                </div>

                <div className="space-y-5">

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                      Model
                    </p>

                    <p className="mt-1 text-sm font-medium text-zinc-800">
                      {agent.model_name}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                      Status
                    </p>

                    <p className="mt-1 text-sm font-medium capitalize text-zinc-800">
                      {status}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                      Instructions
                    </p>

                    <div className="mt-2 max-h-48 overflow-y-auto rounded-xl bg-zinc-50 p-3">
                      <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-600">
                        {agent.system_prompt}
                      </p>
                    </div>
                  </div>

                </div>
              </section>

              {/* EDIT AGENT */}

              <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">

                <h2 className="font-semibold text-zinc-900">
                  Edit agent
                </h2>

                <p className="mt-1 text-sm leading-6 text-zinc-500">
                  Change the instructions,
                  model or status of this
                  AI teammate.
                </p>

                <details className="mt-5">

                  <summary className="cursor-pointer rounded-xl border border-zinc-200 px-4 py-2.5 text-center text-sm font-medium text-zinc-700 transition hover:bg-zinc-50">
                    Edit configuration
                  </summary>

                  <div className="mt-5 border-t border-zinc-100 pt-5">

                    <AgentForm
                      agent={{
                        id: agent.id,
                        name: agent.name,
                        description:
                          agent.description,
                        system_prompt:
                          agent.system_prompt,
                        status,
                        model_name:
                          agent.model_name,
                      }}
                    />

                  </div>
                </details>

              </section>

            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}