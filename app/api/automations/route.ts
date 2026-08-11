import { NextResponse } from "next/server";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { workspace } = await requireCurrentWorkspace();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("automations")
      .select("id, workspace_id, created_by, name, description, trigger_type, trigger_config, actions, enabled, status, created_at, updated_at, metadata")
      .eq("workspace_id", workspace.id)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ automations: data ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load automations." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { workspace, user } = await requireCurrentWorkspace();
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "Automation name is required." }, { status: 400 });

    const triggerType = typeof body.trigger_type === "string" && body.trigger_type.trim() ? body.trigger_type.trim() : "manual";
    const description = typeof body.description === "string" ? body.description.trim() || null : null;
    const triggerConfig = body.trigger_config && typeof body.trigger_config === "object" ? body.trigger_config : {};
    const actions = Array.isArray(body.actions) ? body.actions : [];
    const status = ["draft", "active", "paused", "archived"].includes(body.status) ? body.status : "draft";
    const enabled = typeof body.enabled === "boolean" ? body.enabled : true;

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("automations")
      .insert({
        workspace_id: workspace.id,
        created_by: user.id,
        name,
        description,
        trigger_type: triggerType,
        trigger_config: triggerConfig,
        actions,
        enabled,
        status,
      })
      .select("id, workspace_id, created_by, name, description, trigger_type, trigger_config, actions, enabled, status, created_at, updated_at, metadata")
      .single();
    if (error) throw error;
    return NextResponse.json({ automation: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create automation.";
    return NextResponse.json({ error: message }, { status: message.includes("duplicate") ? 409 : 500 });
  }
}
