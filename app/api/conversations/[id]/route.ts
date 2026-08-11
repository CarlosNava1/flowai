 import { NextResponse } from "next/server";

import {
  getCurrentWorkspace,
} from "@/lib/auth/current-workspace";

import { createClient } from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
) {
  try {
    const workspace =
      await getCurrentWorkspace();

    if (!workspace) {
      return NextResponse.json(
        {
          error: "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase =
      await createClient();

    const { id } =
      await context.params;

    const {
      data: conversation,
      error: conversationError,
    } = await supabase
      .from("conversations")
      .select(`
        id,
        workspace_id,
        created_by,
        title,
        created_at,
        updated_at,
        archived_at,
        metadata
      `)
      .eq("id", id)
      .eq(
        "workspace_id",
        workspace.workspace.id,
      )
      .single();

    if (
      conversationError ||
      !conversation
    ) {
      return NextResponse.json(
        {
          error:
            "Conversation not found.",
        },
        {
          status: 404,
        },
      );
    }

    const {
      data: messages,
      error: messagesError,
    } = await supabase
      .from("conversation_messages")
      .select(`
        id,
        conversation_id,
        workspace_id,
        role,
        content,
        created_by,
        created_at,
        token_count,
        model_name,
        metadata
      `)
      .eq(
        "conversation_id",
        id,
      )
      .eq(
        "workspace_id",
        workspace.workspace.id,
      )
      .order(
        "created_at",
        {
          ascending: true,
        },
      );

    if (messagesError) {
      throw new Error(
        messagesError.message,
      );
    }

    return NextResponse.json({
      conversation,
      messages: messages ?? [],
    });
  } catch (error) {
    console.error(
      "Failed to load conversation",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load conversation.",
      },
      {
        status: 500,
      },
    );
  }
}

export async function PATCH(
  request: Request,
  context: RouteContext,
) {
  try {
    const workspace =
      await getCurrentWorkspace();

    if (!workspace) {
      return NextResponse.json(
        {
          error: "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase =
      await createClient();

    const { id } =
      await context.params;

    const body =
      await request.json();

    const title =
      typeof body?.title === "string"
        ? body.title.trim()
        : "";

    if (!title) {
      return NextResponse.json(
        {
          error:
            "Conversation title cannot be empty.",
        },
        {
          status: 400,
        },
      );
    }

    const {
      data,
      error,
    } = await supabase
      .from("conversations")
      .update({
        title: title.slice(
          0,
          200,
        ),
      })
      .eq("id", id)
      .eq(
        "workspace_id",
        workspace.workspace.id,
      )
      .select(`
        id,
        workspace_id,
        created_by,
        title,
        created_at,
        updated_at,
        archived_at,
        metadata
      `)
      .single();

    if (error) {
      throw new Error(
        error.message,
      );
    }

    return NextResponse.json({
      conversation: data,
    });
  } catch (error) {
    console.error(
      "Failed to update conversation",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not update conversation.",
      },
      {
        status: 500,
      },
    );
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext,
) {
  try {
    const workspace =
      await getCurrentWorkspace();

    if (!workspace) {
      return NextResponse.json(
        {
          error: "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase =
      await createClient();

    const { id } =
      await context.params;

    const {
      error,
    } = await supabase
      .from("conversations")
      .update({
        archived_at:
          new Date().toISOString(),
      })
      .eq("id", id)
      .eq(
        "workspace_id",
        workspace.workspace.id,
      );

    if (error) {
      throw new Error(
        error.message,
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "Failed to archive conversation",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not archive conversation.",
      },
      {
        status: 500,
      },
    );
  }
}