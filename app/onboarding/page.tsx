 "use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FlowAiIcon } from "@/components/flowai-icon";

function makeSlug(value: string) {
  return (
    value
      .toLowerCase()
      .trim()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "my-workspace"
  );
}

export default function OnboardingPage() {
  const router = useRouter();

  const [workspaceName, setWorkspaceName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setError(null);
    setIsLoading(true);

    try {
      const supabase = createClient();

      const {
        data: userData,
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        throw new Error(
          `Could not get authenticated user: ${userError.message}`,
        );
      }

      const user = userData.user;

      if (!user) {
        router.replace("/login");
        return;
      }

      /*
       * Temporary authentication diagnostic.
       *
       * This checks whether the JWT used by the browser
       * is also visible to Postgres through auth.uid().
       */
      const {
        data: authDebug,
        error: authDebugError,
      } = await supabase.rpc("debug_auth_uid");

      console.log("AUTH DEBUG", {
        browserUserId: user.id,
        databaseAuthUid: authDebug,
        error: authDebugError?.message ?? null,
      });

      const name = workspaceName.trim();

      if (!name) {
        throw new Error(
          "Workspace name is required.",
        );
      }

      const slug = makeSlug(name);

      const {
        data: workspace,
        error: workspaceError,
      } = await supabase
        .from("workspaces")
        .insert({
          name,
          slug,
          owner_id: user.id,
        })
        .select("id")
        .single();

      if (workspaceError) {
        throw new Error(
          `Could not create workspace: ${workspaceError.message}`,
        );
      }

      if (!workspace) {
        throw new Error(
          "Workspace was not created.",
        );
      }

      const {
        error: profileError,
      } = await supabase
        .from("profiles")
        .update({
          default_workspace_id: workspace.id,
        })
        .eq("id", user.id);

      if (profileError) {
        throw new Error(
          `Workspace created, but profile could not be updated: ${profileError.message}`,
        );
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create your workspace.",
      );

      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f8] px-5 py-10 text-[#202024]">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md items-center justify-center">
        <div className="w-full">
          <div className="mb-8 text-center">
            <div className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-950">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-950 text-white">
                <FlowAiIcon
                  name="sparkles"
                  className="h-5 w-5"
                />
              </span>

              FlowAI
            </div>
          </div>

          <section className="rounded-3xl border border-zinc-200 bg-white p-7 shadow-sm sm:p-9">
            <div className="text-center">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
                Create your workspace
              </h1>

              <p className="mt-2 text-sm leading-6 text-zinc-500">
                This is where your documents,
                conversations and AI workflows
                will live.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="mt-8"
            >
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-zinc-700">
                  Workspace name
                </span>

                <input
                  required
                  autoFocus
                  value={workspaceName}
                  onChange={(event) =>
                    setWorkspaceName(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  placeholder="Acme"
                />
              </label>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-700"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="mt-5 w-full rounded-xl bg-zinc-950 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoading
                  ? "Creating workspace..."
                  : "Create workspace"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}