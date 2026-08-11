 import { NextResponse } from "next/server";

import {
  getCurrentWorkspace,
} from "@/lib/auth/current-workspace";

import { createClient } from "@/lib/supabase/server";

type CreateConversationBody = {
  title?: string;
};

export async function GET() {
  try {
    const context = await getCurrentWorkspace();

    if (!context) {
      return NextResponse.json(
        {
          error: "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase = await createClient();

    const { data, error } = await supabase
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
      .eq("workspace_id", context.workspace.id)
      .is("archived_at", null)
      .order("updated_at", {
        ascending: false,
      });

    if (error) {
      console.error(
        "Failed to load conversations:",
        error,
      );

      return NextResponse.json(
        {
          error: "Could not load conversations.",
        },
        {
          status: 500,
        },
      );
    }

    return NextResponse.json({
      conversations: data ?? [],
    });
  } catch (error) {
    console.error(
      "GET /api/conversations failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load conversations.",
      },
      {
        status: 500,
      },
    );
  }
}

export async function POST(request: Request) {
  try {
    const context = await getCurrentWorkspace();

    if (!context) {
      return NextResponse.json(
        {
          error: "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase = await createClient();

    let body: CreateConversationBody = {};

    try {
      body = (await request.json()) as CreateConversationBody;
    } catch {
      body = {};
    }

    const title =
      typeof body.title === "string" &&
      body.title.trim().length > 0
        ? body.title.trim()
        : "New Chat";

    const {
      data: conversation,
      error,
    } = await supabase
      .from("conversations")
      .insert({
        workspace_id: context.workspace.id,
        created_by: context.user.id,
        title,
      })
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
      console.error(
        "Failed to create conversation:",
        error,
      );

      return NextResponse.json(
        {
          error: "Could not create conversation.",
        },
        {
          status: 500,
        },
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
      "POST /api/conversations failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not create conversation.",
      },
      {
        status: 500,
      },
    );
  }
}