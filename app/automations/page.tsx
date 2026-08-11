import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { AutomationList } from "@/components/automations/automation-list";
import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

export default async function AutomationsPage() {
  const { workspace } = await requireCurrentWorkspace();
  const supabase = await createClient();
  const { data, error } = await supabase.from("automations").select("id, name, description, trigger_type, enabled, status, updated_at").eq("workspace_id", workspace.id).order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load automations: ${error.message}`);
  return <div className="min-h-screen bg-[#f7f7f8] text-[#202024]"><AppSidebar /><main className="lg:ml-64"><div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12"><header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-violet-600">Workflows</p><h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950 sm:text-4xl">Automations</h1><p className="mt-2 text-base text-zinc-500">Build repeatable workflows for your workspace</p></div><Link href="/automations/new" className="inline-flex items-center justify-center rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white shadow-sm">+ New Automation</Link></header><AutomationList initial={data ?? []} /></div></main></div>;
}
