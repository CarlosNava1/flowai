 import Link from "next/link";

import { AppSidebar } from "@/components/app-sidebar";
import {
  FlowAiIcon,
  type IconName,
} from "@/components/flowai-icon";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

const workspaceCards: {
  title: string;
  description: string;
  icon: IconName;
  tint: string;
  action: string;
  href: string;
}[] = [
  {
    title: "AI Chat",
    description:
      "Ask, create, and move work forward with AI.",
    icon: "chat",
    tint: "bg-violet-100 text-violet-600",
    action: "Start a conversation",
    href: "/chat",
  },
  {
    title: "Documents",
    description:
      "Bring your company knowledge into one place.",
    icon: "document",
    tint: "bg-sky-100 text-sky-600",
    action: "Upload documents",
    href: "/documents",
  },
  {
    title: "Agents",
    description:
      "Create AI teammates for recurring work.",
    icon: "agent",
    tint: "bg-amber-100 text-amber-600",
    action: "Create an agent",
    href: "/agents",
  },
  {
    title: "Automations",
    description:
      "Connect actions and keep work moving.",
    icon: "automation",
    tint: "bg-emerald-100 text-emerald-600",
    action: "Explore automations",
    href: "/automations",
  },
];

type RecentRun = {
  id: string;
  status: string;
  created_at: string;
  automation_id: string | null;
  agent_id: string | null;
  result: string | null;
  agents:
    | {
        name: string;
      }
    | {
        name: string;
      }[]
    | null;
};

type RecentDocument = {
  id: string;
  name: string;
  uploaded_at: string;
  status: string | null;
};

function formatRelativeTime(
  dateString: string,
) {
  const date = new Date(dateString);
  const now = new Date();

  const seconds = Math.floor(
    (now.getTime() - date.getTime()) /
      1000,
  );

  if (seconds < 60) {
    return "Just now";
  }

  const minutes = Math.floor(
    seconds / 60,
  );

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(
    minutes / 60,
  );

  if (hours < 24) {
    return `${hours}h ago`;
  }

  const days = Math.floor(
    hours / 24,
  );

  if (days === 1) {
    return "Yesterday";
  }

  if (days < 7) {
    return `${days} days ago`;
  }

  return date.toLocaleDateString(
    "en",
    {
      day: "numeric",
      month: "short",
    },
  );
}

function getRunStatusLabel(
  status: string,
) {
  switch (status) {
    case "completed":
      return "Completed";

    case "running":
      return "Running";

    case "failed":
      return "Failed";

    default:
      return status;
  }
}

export default async function Home() {
  const {
    user,
    workspace,
  } = await requireCurrentWorkspace();

  const supabase =
    await createClient();

  /*
   * Workspace statistics
   */

  const [
    documentsResult,
    agentsResult,
    automationsResult,
    runsResult,
    recentDocumentsResult,
  ] = await Promise.all([
    supabase
      .from("documents")
      .select(
        "id",
        {
          count: "exact",
          head: true,
        },
      )
      .eq(
        "workspace_id",
        workspace.id,
      ),

    supabase
      .from("agents")
      .select(
        "id",
        {
          count: "exact",
          head: true,
        },
      )
      .eq(
        "workspace_id",
        workspace.id,
      ),

    supabase
      .from("automations")
      .select(
        "id",
        {
          count: "exact",
          head: true,
        },
      )
      .eq(
        "workspace_id",
        workspace.id,
      ),

    supabase
      .from("automation_runs")
      .select(
        `
          id,
          status,
          created_at,
          automation_id,
          agent_id,
          result,
          agents (
            name
          )
        `,
      )
      .eq(
        "workspace_id",
        workspace.id,
      )
      .order(
        "created_at",
        {
          ascending: false,
        },
      )
      .limit(5),

    supabase
      .from("documents")
      .select(
        "id, name, uploaded_at, status",
      )
      .eq(
        "workspace_id",
        workspace.id,
      )
      .order(
        "uploaded_at",
        {
          ascending: false,
        },
      )
      .limit(5),
  ]);

  if (documentsResult.error) {
    throw new Error(
      `Could not load document statistics: ${documentsResult.error.message}`,
    );
  }

  if (agentsResult.error) {
    throw new Error(
      `Could not load agent statistics: ${agentsResult.error.message}`,
    );
  }

  if (automationsResult.error) {
    throw new Error(
      `Could not load automation statistics: ${automationsResult.error.message}`,
    );
  }

  if (runsResult.error) {
    throw new Error(
      `Could not load recent activity: ${runsResult.error.message}`,
    );
  }

  if (recentDocumentsResult.error) {
    throw new Error(
      `Could not load recent documents: ${recentDocumentsResult.error.message}`,
    );
  }

  const documentCount =
    documentsResult.count ?? 0;

  const agentCount =
    agentsResult.count ?? 0;

  const automationCount =
    automationsResult.count ?? 0;

  const recentRuns =
    (runsResult.data ??
      []) as RecentRun[];

  const recentDocuments =
    (recentDocumentsResult.data ??
      []) as RecentDocument[];

  const firstName =
    (
      user.email?.split(
        "@",
      )[0] || "there"
    ).split(/[.\_-]/)[0];

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <AppSidebar />

      <main className="lg:ml-64">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-12">
          {/* Header */}

          <header>
            <p className="text-sm font-medium text-violet-600">
              {workspace.name}
            </p>

            <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-3xl font-semibold tracking-[-0.05em] text-zinc-950 sm:text-4xl">
                  Good to see you,{" "}
                  {firstName}
                </h1>

                <p className="mt-2 text-base text-zinc-500">
                  Your workspace at a glance.
                </p>
              </div>

              <Link
                href="/chat"
                className="inline-flex w-fit items-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800"
              >
                <FlowAiIcon
                  name="plus"
                  className="h-4 w-4"
                />
                New chat
              </Link>
            </div>
          </header>

          {/* Stats */}

          <section className="mt-8 grid gap-4 sm:grid-cols-3">
            <Link
              href="/documents"
              className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-zinc-500">
                  Documents
                </span>

                <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-100 text-sky-600">
                  <FlowAiIcon
                    name="document"
                    className="h-4 w-4"
                  />
                </span>
              </div>

              <p className="mt-5 text-3xl font-semibold tracking-tight text-zinc-950">
                {documentCount}
              </p>

              <p className="mt-1 text-xs text-zinc-400">
                Knowledge sources
              </p>
            </Link>

            <Link
              href="/agents"
              className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-zinc-500">
                  AI Agents
                </span>

                <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-600">
                  <FlowAiIcon
                    name="agent"
                    className="h-4 w-4"
                  />
                </span>
              </div>

              <p className="mt-5 text-3xl font-semibold tracking-tight text-zinc-950">
                {agentCount}
              </p>

              <p className="mt-1 text-xs text-zinc-400">
                AI teammates
              </p>
            </Link>

            <Link
              href="/automations"
              className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-zinc-500">
                  Automations
                </span>

                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-600">
                  <FlowAiIcon
                    name="automation"
                    className="h-4 w-4"
                  />
                </span>
              </div>

              <p className="mt-5 text-3xl font-semibold tracking-tight text-zinc-950">
                {automationCount}
              </p>

              <p className="mt-1 text-xs text-zinc-400">
                Workspace workflows
              </p>
            </Link>
          </section>

          {/* Main grid */}

          <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
            {/* Recent activity */}

            <div className="rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-5">
                <div>
                  <h2 className="font-semibold text-zinc-900">
                    Recent activity
                  </h2>

                  <p className="mt-1 text-sm text-zinc-500">
                    Latest automation executions.
                  </p>
                </div>

                <Link
                  href="/automations"
                  className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900"
                >
                  View all
                </Link>
              </div>

              {recentRuns.length ===
              0 ? (
                <div className="px-6 py-12 text-center">
                  <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-zinc-100">
                    <FlowAiIcon
                      name="automation"
                      className="h-5 w-5 text-zinc-400"
                    />
                  </div>

                  <h3 className="mt-4 text-sm font-semibold text-zinc-900">
                    No activity yet
                  </h3>

                  <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-zinc-500">
                    Run an automation to see its execution history here.
                  </p>

                  <Link
                    href="/automations"
                    className="mt-5 inline-flex rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
                  >
                    Open automations
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {recentRuns.map(
                    (run) => {
                      const agentName =
                        Array.isArray(
                          run.agents,
                        )
                          ? run
                              .agents[0]
                              ?.name
                          : run
                              .agents
                              ?.name;

                      return (
                        <div
                          key={run.id}
                          className="flex items-center gap-4 px-6 py-4"
                        >
                          <span
                            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                              run.status ===
                              "completed"
                                ? "bg-emerald-50 text-emerald-600"
                                : run.status ===
                                    "failed"
                                  ? "bg-red-50 text-red-600"
                                  : "bg-amber-50 text-amber-600"
                            }`}
                          >
                            <span className="text-sm">
                              {run.status ===
                              "completed"
                                ? "✓"
                                : run.status ===
                                    "failed"
                                  ? "!"
                                  : "•"}
                            </span>
                          </span>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-zinc-900">
                              {agentName ??
                                "Automation run"}
                            </p>

                            <p className="mt-0.5 text-xs text-zinc-500">
                              {getRunStatusLabel(
                                run.status,
                              )}{" "}
                              ·{" "}
                              {formatRelativeTime(
                                run.created_at,
                              )}
                            </p>
                          </div>

                          {run.automation_id && (
                            <Link
                              href={`/automations/${run.automation_id}`}
                              className="hidden text-xs font-medium text-zinc-400 hover:text-zinc-800 sm:block"
                            >
                              View
                            </Link>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
              )}
            </div>

            {/* Recent documents */}

            <div className="rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-5">
                <div>
                  <h2 className="font-semibold text-zinc-900">
                    Recent documents
                  </h2>

                  <p className="mt-1 text-sm text-zinc-500">
                    Latest knowledge added.
                  </p>
                </div>

                <Link
                  href="/documents"
                  className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900"
                >
                  View all
                </Link>
              </div>

              {recentDocuments.length ===
              0 ? (
                <div className="px-6 py-12 text-center">
                  <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-zinc-100">
                    <FlowAiIcon
                      name="document"
                      className="h-5 w-5 text-zinc-400"
                    />
                  </div>

                  <h3 className="mt-4 text-sm font-semibold text-zinc-900">
                    No documents yet
                  </h3>

                  <p className="mt-1 text-sm leading-6 text-zinc-500">
                    Add documents to build your workspace knowledge.
                  </p>

                  <Link
                    href="/documents"
                    className="mt-5 inline-flex rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Add documents
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {recentDocuments.map(
                    (document) => (
                      <Link
                        key={document.id}
                        href="/documents"
                        className="flex items-center gap-3 px-6 py-4 transition hover:bg-zinc-50"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600">
                          <FlowAiIcon
                            name="document"
                            className="h-4 w-4"
                          />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-zinc-800">
                            {document.name}
                          </span>

                          <span className="mt-0.5 block text-xs text-zinc-400">
                            {formatRelativeTime(
                              document.uploaded_at,
                            )}
                          </span>
                        </span>

                        <FlowAiIcon
                          name="arrow"
                          className="h-3.5 w-3.5 shrink-0 text-zinc-300"
                        />
                      </Link>
                    ),
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Welcome banner */}

          <section className="relative mt-8 overflow-hidden rounded-3xl bg-[#242429] px-6 py-7 text-white shadow-sm sm:px-8 sm:py-9">
            <div className="absolute -right-10 -top-14 h-48 w-48 rounded-full bg-violet-500/25 blur-2xl" />
            <div className="absolute bottom-0 right-16 h-20 w-20 rounded-full bg-sky-400/20 blur-xl" />

            <div className="relative max-w-2xl">
              <span className="mb-5 grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-violet-200">
                <FlowAiIcon
                  name="sparkles"
                  className="h-5 w-5"
                />
              </span>

              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Your intelligent workspace.
              </h2>

              <p className="mt-2 text-sm leading-6 text-zinc-300 sm:text-base">
                FlowAI brings your knowledge,
                conversations, AI agents and
                workflows together so your team
                can do its best work.
              </p>

              <Link
                href="/documents"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-100"
              >
                Explore documents

                <FlowAiIcon
                  name="arrow"
                  className="h-4 w-4"
                />
              </Link>
            </div>
          </section>

          {/* Workspace shortcuts */}

          <section className="mt-10">
            <div className="mb-5">
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900">
                Workspace
              </h2>

              <p className="mt-1 text-sm text-zinc-500">
                Everything you need to get started.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {workspaceCards.map(
                (card) => (
                  <Link
                    key={card.title}
                    href={card.href}
                    className="group rounded-2xl border border-zinc-200 bg-white p-5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
                  >
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-xl ${card.tint}`}
                    >
                      <FlowAiIcon
                        name={card.icon}
                        className="h-5 w-5"
                      />
                    </span>

                    <h3 className="mt-5 font-semibold text-zinc-900">
                      {card.title}
                    </h3>

                    <p className="mt-2 min-h-10 text-sm leading-5 text-zinc-500">
                      {card.description}
                    </p>

                    <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-700 transition group-hover:text-violet-600">
                      {card.action}

                      <FlowAiIcon
                        name="arrow"
                        className="h-3.5 w-3.5"
                      />
                    </span>
                  </Link>
                ),
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}