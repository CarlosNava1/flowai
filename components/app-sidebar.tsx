 "use client";

import Link from "next/link";
import {
  usePathname,
  useRouter,
} from "next/navigation";
import {
  useEffect,
  useState,
} from "react";

import { createClient } from "@/lib/supabase/client";

import {
  FlowAiIcon,
  type IconName,
} from "@/components/flowai-icon";

const navigation: {
  label: string;
  href: string;
  icon: IconName;
}[] = [
  {
    label: "Overview",
    href: "/",
    icon: "dashboard",
  },
  {
    label: "Documents",
    href: "/documents",
    icon: "document",
  },
  {
    label: "AI Agents",
    href: "/agents",
    icon: "agent",
  },
  {
    label: "Automations",
    href: "/automations",
    icon: "automation",
  },
  {
    label: "AI Chat",
    href: "/chat",
    icon: "chat",
  },
];

export function AppSidebar() {
  const pathname =
    usePathname();

  const router =
    useRouter();

  const [
    fullName,
    setFullName,
  ] = useState("Account");

  const [
    workspaceName,
    setWorkspaceName,
  ] = useState("Workspace");

  useEffect(() => {
    const supabase =
      createClient();

    async function loadIdentity() {
      const {
        data: userData,
      } =
        await supabase.auth.getUser();

      const user =
        userData.user;

      if (!user) {
        return;
      }

      const {
        data: profile,
      } =
        await supabase
          .from("profiles")
          .select(
            "full_name, default_workspace_id",
          )
          .eq(
            "id",
            user.id,
          )
          .maybeSingle();

      setFullName(
        profile?.full_name ||
          user.email?.split(
            "@",
          )[0] ||
          "Account",
      );

      if (
        profile?.default_workspace_id
      ) {
        const {
          data: workspace,
        } =
          await supabase
            .from("workspaces")
            .select("name")
            .eq(
              "id",
              profile.default_workspace_id,
            )
            .maybeSingle();

        if (
          workspace?.name
        ) {
          setWorkspaceName(
            workspace.name,
          );
        }
      }
    }

    void loadIdentity();

    const {
      data: listener,
    } =
      supabase.auth.onAuthStateChange(
        () => {
          void loadIdentity();
        },
      );

    return () =>
      listener.subscription.unsubscribe();
  }, []);

  async function signOut() {
    const supabase =
      createClient();

    await supabase.auth.signOut();

    router.replace(
      "/login",
    );

    router.refresh();
  }

  return (
    <aside className="fixed inset-x-0 top-0 z-40 border-b border-zinc-200 bg-white lg:bottom-0 lg:right-auto lg:w-64 lg:border-b-0 lg:border-r">
      {/* Header */}

      <div className="flex h-16 items-center justify-between border-b border-zinc-100 px-4 lg:h-20 lg:px-5">
        <Link
          href="/"
          className="flex items-center gap-2.5"
        >
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-zinc-950 text-white">
            <FlowAiIcon
              name="sparkles"
              className="h-4 w-4"
            />
          </span>

          <span className="text-lg font-semibold tracking-[-0.03em] text-zinc-950">
            FlowAI
          </span>
        </Link>

        <Link
          href="/chat"
          aria-label="Create new"
          className="grid h-8 w-8 place-items-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 lg:hidden"
        >
          <FlowAiIcon
            name="plus"
            className="h-4 w-4"
          />
        </Link>
      </div>

      {/* Workspace label */}

      <div className="hidden px-6 pt-5 lg:block">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
          Workspace
        </p>

        <p className="mt-1 truncate text-sm font-medium text-zinc-700">
          {workspaceName}
        </p>
      </div>

      {/* Navigation */}

      <nav
        aria-label="Main navigation"
        className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-1 lg:px-3 lg:py-5"
      >
        {navigation.map(
          (item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(
                    item.href,
                  );

            const className = `
              flex shrink-0 items-center gap-3 rounded-xl
              px-3 py-2.5 text-sm font-medium transition
              lg:w-full
              ${
                active
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800"
              }
            `;

            return (
              <Link
                key={
                  item.label
                }
                href={
                  item.href
                }
                className={
                  className
                }
              >
                <FlowAiIcon
                  name={
                    item.icon
                  }
                  className="h-[18px] w-[18px]"
                />

                {item.label}
              </Link>
            );
          },
        )}

        {/* Separator */}

        <div className="hidden pt-4 lg:block">
          <div className="border-t border-zinc-100" />
        </div>

        {/* Settings */}

        <Link
          href="/settings"
          className={`
            hidden items-center gap-3 rounded-xl
            px-3 py-2.5 text-sm font-medium
            transition lg:flex lg:w-full
            ${
              pathname.startsWith(
                "/settings",
              )
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800"
            }
          `}
        >
          <FlowAiIcon
            name="settings"
            className="h-[18px] w-[18px]"
          />

          Settings
        </Link>
      </nav>

      {/* User */}

      <div className="hidden border-t border-zinc-100 p-3 lg:absolute lg:inset-x-0 lg:bottom-0 lg:block">
        <button
          type="button"
          onClick={() =>
            void signOut()
          }
          title="Sign out"
          className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-zinc-50"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#fecaca] to-[#ddd6fe] text-xs font-semibold uppercase text-[#7c3aed]">
            {fullName
              .slice(0, 1)
              .toUpperCase()}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-zinc-800">
              {fullName}
            </span>

            <span className="block truncate text-xs text-zinc-500">
              {workspaceName}
            </span>
          </span>

          <FlowAiIcon
            name="chevron"
            className="h-4 w-4 rotate-90 text-zinc-400"
          />
        </button>
      </div>
    </aside>
  );
}