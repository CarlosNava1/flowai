import { AppSidebar } from "@/components/app-sidebar";
import { AutomationForm } from "@/components/automations/automation-form";

export default function NewAutomationPage() {
  return <div className="min-h-screen bg-[#f7f7f8] text-[#202024]"><AppSidebar /><main className="lg:ml-64"><div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12"><p className="text-sm font-medium text-violet-600">Automations</p><h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-zinc-950">New automation</h1><p className="mt-2 mb-8 text-base text-zinc-500">Configure the automation. Execution will be added later.</p><AutomationForm /></div></main></div>;
}
