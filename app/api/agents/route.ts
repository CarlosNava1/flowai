 import { NextResponse } from "next/server";

import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

const allowedStatuses = new Set([
  "draft",
  "active",
  "paused",
  "archived",
]);

const agentSelectFields =
  "id, workspace_id, created_by, name, description, system_prompt, status, model_name, created_at, updated_at";

/**
 * GET /api/agents
 *
 * Returns all Agents belonging to the
 * current workspace.
 */
export async function GET() {
  try {
    const { workspace } =
      await requireCurrentWorkspace();

    const supabase =
      await createClient();

    const {
      data,
      error,
    } = await supabase
      .from("agents")
      .select(agentSelectFields)
      .eq(
        "workspace_id",
        workspace.id,
      )
      .order(
        "updated_at",
        {
          ascending: false,
        },
      );

    if (error) {
      throw new Error(
        error.message,
      );
    }

    return NextResponse.json({
      agents: data ?? [],
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not load agents.";

    const status =
      message ===
      "Authentication required."
        ? 401
        : 500;

    return NextResponse.json(
      {
        error: message,
      },
      {
        status,
      },
    );
  }
}

/**
 * POST /api/agents
 *
 * Creates a new Agent.
 */
export async function POST(
  request: Request,
) {
  try {
    const {
      user,
      workspace,
    } =
      await requireCurrentWorkspace();

    const body =
      (await request.json()) as {
        name?: unknown;
        description?: unknown;
        system_prompt?: unknown;
        model_name?: unknown;
        status?: unknown;
      };

    const name =
      typeof body.name ===
      "string"
        ? body.name.trim()
        : "";

    const description =
      typeof body.description ===
      "string"
        ? body.description.trim()
        : "";

    const systemPrompt =
      typeof body.system_prompt ===
      "string"
        ? body.system_prompt.trim()
        : "";

    const modelName =
      typeof body.model_name ===
        "string" &&
      body.model_name.trim()
        ? body.model_name.trim()
        : "gpt-4o-mini";

    const status =
      typeof body.status ===
        "string" &&
      allowedStatuses.has(
        body.status,
      )
        ? body.status
        : "draft";

    if (!name) {
      return NextResponse.json(
        {
          error:
            "Agent name is required.",
        },
        {
          status: 400,
        },
      );
    }

    if (!systemPrompt) {
      return NextResponse.json(
        {
          error:
            "System instructions are required.",
        },
        {
          status: 400,
        },
      );
    }

    const supabase =
      await createClient();

    const {
      data,
      error,
    } = await supabase
      .from("agents")
      .insert({
        workspace_id:
          workspace.id,
        created_by: user.id,
        name,
        description:
          description || null,
        system_prompt:
          systemPrompt,
        model_name:
          modelName,
        status,
      })
      .select(
        agentSelectFields,
      )
      .single();

    if (error) {
      if (
        error.code ===
        "23505"
      ) {
        return NextResponse.json(
          {
            error:
              "An agent with this name already exists in this workspace.",
          },
          {
            status: 409,
          },
        );
      }

      return NextResponse.json(
        {
          error:
            error.message,
        },
        {
          status: 400,
        },
      );
    }

    return NextResponse.json(
      {
        agent: data,
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not create agent.";

    return NextResponse.json(
      {
        error: message,
      },
      {
        status: 500,
      },
    );
  }
}