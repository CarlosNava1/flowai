import { NextResponse } from "next/server";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

async function getContext(id: string) {
  const { workspace } = await requireCurrentWorkspace();
  const supabase = await createClient();
  return { workspace, supabase, id };
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { workspace, supabase } = await getContext(id);
    const body = await request.json();
    const patch: Record<string, unknown> = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return NextResponse.json({ error: "Automation name is required." }, { status: 400 });
      patch.name = name;
    }
    if (typeof body.description === "string" || body.description === null) patch.description = typeof body.description === "string" ? body.description.trim() || null : null;
    if (typeof body.trigger_type === "string" && body.trigger_type.trim()) patch.trigger_type = body.trigger_type.trim();
    if (body.trigger_config && typeof body.trigger_config === "object") patch.trigger_config = body.trigger_config;
    if (Array.isArray(body.actions)) patch.actions = body.actions;
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (["draft", "active", "paused", "archived"].includes(body.status)) patch.status = body.status;

    if (Object.keys(patch).length === 0) return NextResponse.json({ error: "No changes provided." }, { status: 400 });

    const { data, error } = await supabase
      .from("automations")
      .update(patch)
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .select("id, workspace_id, created_by, name, description, trigger_type, trigger_config, actions, enabled, status, created_at, updated_at, metadata")
      .single();
    if (error) throw error;
    return NextResponse.json({ automation: data });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update automation." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { workspace, supabase } = await getContext(id);
    const { error } = await supabase.from("automations").delete().eq("id", id).eq("workspace_id", workspace.id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete automation." }, { status: 500 });
  }
}
