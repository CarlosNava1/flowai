"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FlowAiIcon } from "@/components/flowai-icon";

function makeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "my-workspace";
}

export default function OnboardingPage() {
  const router = useRouter();
  const [workspaceName, setWorkspaceName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    const supabase = createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      router.replace("/login");
      return;
    }

    const name = workspaceName.trim();
    const slug = makeSlug(name);

    const { data: workspace, error: workspaceError } = await supabase
      .from("workspaces")
      .insert({ name, slug, owner_id: userData.user.id })
      .select("id")
      .single();

    if (workspaceError || !workspace) {
      setError(workspaceError?.message ?? "Could not create your workspace.");
      setIsLoading(false);
      return;
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update({ default_workspace_id: workspace.id })
      .eq("id", userData.user.id);

    if (profileError) {
      setError(profileError.message);
      setIsLoading(false);
      return;
    }

    router.replace("/");
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-[#f7f7f8] px-5 py-10 text-[#202024]">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-lg items-center justify-center">
        <section className="w-full rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm sm:p-10">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#242429] text-white">
            <FlowAiIcon name="sparkles" className="h-5 w-5" />
          </span>
          <h1 className="mt-7 text-2xl font-semibold tracking-tight text-zinc-950">Create your workspace</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-500">
            This is where your documents, conversations and AI workflows will live.
          </p>

          <form onSubmit={handleSubmit} className="mt-8">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-zinc-700">Workspace name</span>
              <input
                required
                autoFocus
                value={workspaceName}
                onChange={(event) => setWorkspaceName(event.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                placeholder="Acme"
              />
            </label>

            {error && (
              <div role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-5 w-full rounded-xl bg-zinc-950 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "Creating workspace..." : "Create workspace"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
