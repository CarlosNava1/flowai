import { NextResponse } from "next/server";

import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(
  _request: Request,
  context: RouteContext,
) {
  try {
    const {
      workspace,
    } =
      await requireCurrentWorkspace();

    const { id } =
      await context.params;

    const supabase =
      await createClient();

    const {
      data: automation,
      error: automationError,
    } = await supabase
      .from("automations")
      .select("id")
      .eq(
        "id",
        id,
      )
      .eq(
        "workspace_id",
        workspace.id,
      )
      .maybeSingle();

    if (automationError) {
      throw new Error(
        automationError.message,
      );
    }

    if (!automation) {
      return NextResponse.json(
        {
          error:
            "Automation not found.",
        },
        {
          status: 404,
        },
      );
    }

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
        id,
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
        runsError.message,
      );
    }

    const normalizedRuns =
      (runs ?? []).map(
        (run) => ({
          ...run,

          agent:
            Array.isArray(
              run.agents,
            )
              ? (run.agents[0] ??
                null)
              : run.agents ?? null,

          sources:
            Array.isArray(
              run.sources,
            )
              ? run.sources
              : [],
        }),
      );

    return NextResponse.json({
      runs:
        normalizedRuns,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not load automation runs.";

    return NextResponse.json(
      {
        error:
          message,
      },
      {
        status:
          message ===
          "Authentication required."
            ? 401
            : 500,
      },
    );
  }
}