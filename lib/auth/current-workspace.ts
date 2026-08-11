import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentWorkspace = {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
};

export type CurrentWorkspaceContext = {
  user: { id: string; email?: string };
  workspace: CurrentWorkspace;
};

export async function getCurrentWorkspace(): Promise<CurrentWorkspaceContext | null> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    return null;
  }

  const userId = String(claimsData.claims.sub);

  const { data: profile } = await supabase
    .from("profiles")
    .select("default_workspace_id, email")
    .eq("id", userId)
    .maybeSingle();

  let workspaceId = profile?.default_workspace_id ?? null;

  if (!workspaceId) {
    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("joined_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    workspaceId = membership?.workspace_id ?? null;
  }

  if (!workspaceId) {
    return null;
  }

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name, slug, owner_id")
    .eq("id", workspaceId)
    .maybeSingle();

  if (workspaceError || !workspace) {
    return null;
  }

  return {
    user: { id: userId, email: profile?.email ?? undefined },
    workspace,
  };
}

export async function requireCurrentWorkspace(): Promise<CurrentWorkspaceContext> {
  const context = await getCurrentWorkspace();

  if (!context) {
    redirect("/onboarding");
  }

  return context;
}
