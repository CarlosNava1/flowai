import { NextResponse } from "next/server";

import {
  requireCurrentWorkspace,
} from "@/lib/auth/current-workspace";

import {
  createClient,
} from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const conversationSelect = `
  id,
  workspace_id,
  created_by,
  title,
  created_at,
  updated_at,
  archived_at,
  metadata
`;

async function getAgent(
  workspaceId: string,
  agentId: string,
) {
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
        workspace_id,
        name,
        status,
        model_name
      `,
    )
    .eq(
      "id",
      agentId,
    )
    .eq(
      "workspace_id",
      workspaceId,
    )
    .maybeSingle();

  if (error) {
    throw new Error(
      error.message,
    );
  }

  return agent;
}

/*
 * GET
 *
 * Returns only conversations
 * belonging to this Agent.
 */
export async function GET(
  _request: Request,
  context: RouteContext,
) {
  try {
    const {
      workspace,
    } =
      await requireCurrentWorkspace();

    const { id: agentId } =
      await context.params;

    const agent =
      await getAgent(
        workspace.id,
        agentId,
      );

    if (!agent) {
      return NextResponse.json(
        {
          error:
            "Agent not found.",
        },
        {
          status: 404,
        },
      );
    }

    const supabase =
      await createClient();

    const {
      data: conversations,
      error,
    } =
      await supabase
        .from("conversations")
        .select(
          conversationSelect,
        )
        .eq(
          "workspace_id",
          workspace.id,
        )
        .eq(
          "metadata->>agent_id",
          agentId,
        )
        .is(
          "archived_at",
          null,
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
      agent,
      conversations:
        conversations ?? [],
    });
  } catch (error) {
    console.error(
      "Failed to load agent conversations",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load agent conversations.",
      },
      {
        status: 500,
      },
    );
  }
}

/*
 * POST
 *
 * Creates a new conversation
 * associated with this Agent.
 */
export async function POST(
  request: Request,
  context: RouteContext,
) {
  try {
    const {
      user,
      workspace,
    } =
      await requireCurrentWorkspace();

    const { id: agentId } =
      await context.params;

    const agent =
      await getAgent(
        workspace.id,
        agentId,
      );

    if (!agent) {
      return NextResponse.json(
        {
          error:
            "Agent not found.",
        },
        {
          status: 404,
        },
      );
    }

    const body =
      (await request.json().catch(
        () => ({}),
      )) as {
        title?: unknown;
      };

    const title =
      typeof body.title ===
      "string"
        ? body.title.trim()
        : "";

    const supabase =
      await createClient();

    const {
      data: conversation,
      error,
    } =
      await supabase
        .from("conversations")
        .insert({
          workspace_id:
            workspace.id,

          created_by:
            user.id,

          title:
            title
              ? title.slice(
                  0,
                  200,
                )
              : "New Chat",

          metadata: {
            agent_id:
              agentId,

            agent_name:
              agent.name,
          },
        })
        .select(
          conversationSelect,
        )
        .single();

    if (error) {
      throw new Error(
        error.message,
      );
    }

    return NextResponse.json(
      {
        conversation,
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    console.error(
      "Failed to create agent conversation",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not create agent conversation.",
      },
      {
        status: 500,
      },
    );
  }
}