"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AppSidebar } from "@/components/app-sidebar";
import { FlowAiIcon } from "@/components/flowai-icon";

type Profile = {
  full_name: string | null;
  email: string | null;
  default_workspace_id: string | null;
};

type Workspace = {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [fullName, setFullName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [workspaceMessage, setWorkspaceMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const supabase = createClient();

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        router.replace("/login");
        return;
      }

      const user = userData.user;

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, email, default_workspace_id")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        if (!cancelled) {
          setError(profileError.message);
          setLoading(false);
        }
        return;
      }

      let workspaceData: Workspace | null = null;

      if (profileData?.default_workspace_id) {
        const { data } = await supabase
          .from("workspaces")
          .select("id, name, slug, owner_id")
          .eq("id", profileData.default_workspace_id)
          .maybeSingle();

        workspaceData = data;
      }

      if (!workspaceData) {
        const { data: membership } = await supabase
          .from("workspace_members")
          .select("workspace_id")
          .eq("user_id", user.id)
          .eq("status", "active")
          .order("joined_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (membership?.workspace_id) {
          const { data } = await supabase
            .from("workspaces")
            .select("id, name, slug, owner_id")
            .eq("id", membership.workspace_id)
            .maybeSingle();

          workspaceData = data;
        }
      }

      if (cancelled) return;

      const nextProfile = {
        full_name: profileData?.full_name ?? null,
        email: profileData?.email ?? user.email ?? null,
        default_workspace_id: profileData?.default_workspace_id ?? workspaceData?.id ?? null,
      };

      setProfile(nextProfile);
      setFullName(nextProfile.full_name ?? "");
      setWorkspace(workspaceData);
      setWorkspaceName(workspaceData?.name ?? "");
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setProfileMessage(null);
    setError(null);
    setSavingProfile(true);

    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      router.replace("/login");
      return;
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim() || null })
      .eq("id", userData.user.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setProfile((current) =>
        current ? { ...current, full_name: fullName.trim() || null } : current,
      );
      setProfileMessage("Profile updated successfully.");
    }

    setSavingProfile(false);
  }

  async function saveWorkspace(event: FormEvent) {
    event.preventDefault();
    setWorkspaceMessage(null);
    setError(null);

    if (!workspace) return;

    const nextName = workspaceName.trim();
    if (!nextName) {
      setWorkspaceMessage("Workspace name is required.");
      return;
    }

    setSavingWorkspace(true);

    const supabase = createClient();

    const { data: updatedWorkspace, error: updateError } = await supabase
      .from("workspaces")
      .update({ name: nextName })
      .eq("id", workspace.id)
      .select("id, name, slug, owner_id")
      .single();

    if (updateError) {
      setError(updateError.message);
    } else {
      setWorkspace(updatedWorkspace);
      setWorkspaceMessage("Workspace updated successfully.");
    }

    setSavingWorkspace(false);
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fafafa]">
        <AppSidebar />
        <main className="lg:pl-64">
          <div className="mx-auto max-w-4xl px-5 py-8 lg:px-10">
            <div className="h-8 w-40 animate-pulse rounded bg-zinc-200" />
            <div className="mt-8 h-48 animate-pulse rounded-2xl bg-zinc-100" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafafa]">
      <AppSidebar />

      <main className="lg:pl-64">
        <div className="mx-auto max-w-4xl px-5 py-8 lg:px-10 lg:py-10">
          <div className="mb-8">
            <p className="text-sm font-medium text-violet-600">Settings</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">
              Settings
            </h1>
            <p className="mt-2 text-sm text-zinc-500">
              Manage your profile and current workspace.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="space-y-6">
            <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-zinc-100">
                  <FlowAiIcon name="settings" className="h-4 w-4 text-zinc-700" />
                </div>
                <div>
                  <h2 className="font-semibold text-zinc-950">Profile</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Update the information shown in FlowAI.
                  </p>
                </div>
              </div>

              <form onSubmit={saveProfile} className="mt-6 space-y-5">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-zinc-700">
                    Full name
                  </span>
                  <input
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                    placeholder="Your name"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-zinc-700">
                    Email
                  </span>
                  <input
                    value={profile?.email ?? ""}
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-sm text-zinc-500 outline-none"
                  />
                  <span className="mt-2 block text-xs text-zinc-400">
                    Your authentication email cannot be changed here.
                  </span>
                </label>

                <div className="flex items-center justify-between gap-4">
                  {profileMessage ? (
                    <p className="text-sm text-emerald-600">{profileMessage}</p>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {savingProfile ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-zinc-100">
                  <FlowAiIcon name="dashboard" className="h-4 w-4 text-zinc-700" />
                </div>
                <div>
                  <h2 className="font-semibold text-zinc-950">Workspace</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Manage the current workspace identity.
                  </p>
                </div>
              </div>

              {workspace ? (
                <form onSubmit={saveWorkspace} className="mt-6 space-y-5">
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-zinc-700">
                      Workspace name
                    </span>
                    <input
                      value={workspaceName}
                      onChange={(event) => setWorkspaceName(event.target.value)}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                    />
                  </label>

                  <div>
                    <span className="mb-2 block text-sm font-medium text-zinc-700">
                      Slug
                    </span>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-sm text-zinc-500">
                      {workspace.slug}
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block text-sm font-medium text-zinc-700">
                      Workspace ID
                    </span>
                    <div className="break-all rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 font-mono text-xs text-zinc-500">
                      {workspace.id}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    {workspaceMessage ? (
                      <p className="text-sm text-emerald-600">{workspaceMessage}</p>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      disabled={savingWorkspace}
                      className="rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {savingWorkspace ? "Saving..." : "Save workspace"}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="mt-6 rounded-xl bg-zinc-50 px-4 py-3 text-sm text-zinc-500">
                  No active workspace found.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h2 className="font-semibold text-zinc-950">Account</h2>
              <p className="mt-1 text-sm text-zinc-500">
                End the current FlowAI session on this device.
              </p>

              <div className="mt-6 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-800">
                    Sign out
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    You will be returned to the login screen.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                >
                  Sign out
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
