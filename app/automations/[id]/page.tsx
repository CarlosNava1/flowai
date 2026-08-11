 import Link from "next/link";
import { notFound } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";

import {
  AutomationForm,
  type AutomationFormValue,
} from "@/components/automations/automation-form";

import { AutomationRunButton } from "@/components/automations/automation-run-button";

import { AutomationRunHistory } from "@/components/automations/automation-run-history";

import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

type AutomationAction = {
  type?: string;
  agent_id?: string;
  prompt?: string;
};

type ScheduleConfig = {
  frequency: "hourly" | "daily" | "weekly";
  time: string;
  day_of_week: string;
};

export default async function AutomationEditPage({
  params,
}: Props) {
  const { id } = await params;

  const { workspace } =
    await requireCurrentWorkspace();

  const supabase =
    await createClient();

  /*
   * Load automation.
   */

  const {
    data,
    error,
  } = await supabase
    .from("automations")
    .select(
      "id, name, description, trigger_type, trigger_config, actions, enabled, status",
    )
    .eq(
      "id",
      id,
    )
    .eq(
      "workspace_id",
      workspace.id,
    )
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not load automation: ${error.message}`,
    );
  }

  if (!data) {
    notFound();
  }

  /*
   * Recover Agent and prompt
   * from the stored actions JSONB.
   */

  const actions =
    Array.isArray(data.actions)
      ? (data.actions as AutomationAction[])
      : [];

  const agentAction =
    actions.find(
      (action) =>
        action.type === "agent",
    );

  /*
   * Recover schedule configuration
   * from trigger_config.
   */

  let triggerConfig:
    | ScheduleConfig
    | undefined;

  if (
    data.trigger_config &&
    typeof data.trigger_config ===
      "object" &&
    !Array.isArray(
      data.trigger_config,
    )
  ) {
    const config =
      data.trigger_config as Record<
        string,
        unknown
      >;

    const frequency =
      config.frequency;

    const time =
      config.time;

    const dayOfWeek =
      config.day_of_week;

    if (
      (frequency === "hourly" ||
        frequency === "daily" ||
        frequency === "weekly") &&
      typeof time === "string" &&
      typeof dayOfWeek === "string"
    ) {
      triggerConfig = {
        frequency,
        time,
        day_of_week:
          dayOfWeek,
      };
    }
  }

  /*
   * Values passed to AutomationForm.
   */

  const initial: AutomationFormValue = {
    id: data.id,

    name: data.name,

    description:
      data.description ?? "",

    trigger_type:
      data.trigger_type,

    trigger_config:
      triggerConfig,

    enabled:
      data.enabled,

    status:
      data.status as
        | "draft"
        | "active"
        | "paused"
        | "archived",

    agent_id:
      agentAction?.agent_id ??
      "",

    prompt:
      agentAction?.prompt ??
      "",
  };

  /*
   * Load execution history.
   */

  const {
    data: runs,
    error: runsError,
  } = await supabase
    .from("automation_runs")
    .select(
      `
        id,
        status,
        prompt,
        result,
        error,
        sources,
        started_at,
        completed_at,
        created_at,
        agent_id,
        agents (
          id,
          name
        )
      `,
    )
    .eq(
      "automation_id",
      data.id,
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
    .limit(50);

  if (runsError) {
    throw new Error(
      `Could not load automation runs: ${runsError.message}`,
    );
  }

  /*
   * Normalize the Supabase relation
   * so AutomationRunHistory receives
   * the expected Agent object.
   */

  const initialRuns =
    (runs ?? []).map(
      (run) => ({
        id: run.id,

        status:
          run.status as
            | "running"
            | "completed"
            | "failed",

        prompt:
          run.prompt,

        result:
          run.result,

        error:
          run.error,

        sources:
          Array.isArray(
            run.sources,
          )
            ? run.sources
            : [],

        started_at:
          run.started_at,

        completed_at:
          run.completed_at,

        created_at:
          run.created_at,

        agent:
          Array.isArray(
            run.agents,
          )
            ? (
                run.agents[0] ??
                null
              )
            : run.agents ?? null,
      }),
    );

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <AppSidebar />

      <main className="lg:ml-64">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
          <Link
            href="/automations"
            className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900"
          >
            ← Back to Automations
          </Link>

          <header className="mb-8 mt-5">
            <p className="text-sm font-medium text-violet-600">
              Workflow
            </p>

            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">
              Edit automation
            </h1>

            <p className="mt-2 text-base text-zinc-500">
              Update this automation&apos;s
              configuration.
            </p>
          </header>

          <AutomationForm
            initial={initial}
          />

          <AutomationRunButton
            automationId={data.id}
          />

          <AutomationRunHistory
            initialRuns={initialRuns}
          />
        </div>
      </main>
    </div>
  );
}