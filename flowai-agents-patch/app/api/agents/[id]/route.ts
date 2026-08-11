import { NextResponse } from "next/server";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

const allowedStatuses = new Set(["draft", "active", "paused", "archived"]);

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { workspace } = await requireCurrentWorkspace();
    const { id } = await params;
    const body = (await request.json()) as {
      name?: unknown;
      description?: unknown;
      system_prompt?: unknown;
      model_name?: unknown;
      status?: unknown;
    };

    const updates: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return NextResponse.json({ error: "Agent name is required." }, { status: 400 });
      }
      updates.name = name;
    }

    if (body.description !== undefined) {
      updates.description =
        typeof body.description === "string" && body.description.trim()
          ? body.description.trim()
          : null;
    }

    if (body.system_prompt !== undefined) {
      const prompt =
        typeof body.system_prompt === "string" ? body.system_prompt.trim() : "";
      if (!prompt) {
        return NextResponse.json(
          { error: "System instructions are required." },
          { status: 400 },
        );
      }
      updates.system_prompt = prompt;
    }

    if (body.model_name !== undefined) {
      const model =
        typeof body.model_name === "string" ? body.model_name.trim() : "";
      if (!model) {
        return NextResponse.json({ error: "Model is required." }, { status: 400 });
      }
      updates.model_name = model;
    }

    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !allowedStatuses.has(body.status)) {
        return NextResponse.json({ error: "Invalid agent status." }, { status: 400 });
      }
      updates.status = body.status;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No changes supplied." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("agents")
      .update(updates)
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .select(
        "id, workspace_id, created_by, name, description, system_prompt, status, model_name, created_at, updated_at",
      )
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "An agent with this name already exists in this workspace." },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ agent: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update agent.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { workspace } = await requireCurrentWorkspace();
    const { id } = await params;
    const supabase = await createClient();

    const { error } = await supabase
      .from("agents")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete agent.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
