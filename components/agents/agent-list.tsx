 "use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlowAiIcon } from "@/components/flowai-icon";

type Agent = {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  status: "draft" | "active" | "paused" | "archived";
  model_name: string;
  created_at: string;
  updated_at: string;
};

const statusLabel: Record<
  Agent["status"],
  string
> = {
  draft: "Draft",
  active: "Active",
  paused: "Paused",
  archived: "Archived",
};

export function AgentList({
  initialAgents,
}: {
  initialAgents: Agent[];
}) {
  const router = useRouter();

  const [agents, setAgents] =
    useState(initialAgents);

  const [deletingId, setDeletingId] =
    useState<string | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  async function removeAgent(
    id: string,
  ) {
    if (
      !window.confirm(
        "Delete this agent?",
      )
    ) {
      return;
    }

    setDeletingId(id);
    setError(null);

    try {
      const response =
        await fetch(
          `/api/agents/${id}`,
          {
            method: "DELETE",
          },
        );

      const payload =
        await response
          .json()
          .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          payload.error ??
            "Could not delete agent.",
        );
      }

      setAgents(
        (current) =>
          current.filter(
            (agent) =>
              agent.id !== id,
          ),
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not delete agent.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (agents.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-200 bg-white px-6 py-16 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <FlowAiIcon
            name="agent"
            className="h-5 w-5"
          />
        </div>

        <h2 className="mt-5 text-lg font-semibold text-zinc-900">
          No agents yet
        </h2>

        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
          Create your first AI teammate
          with its own instructions and
          model.
        </p>

        <Link
          href="/agents/new"
          className="mt-6 inline-flex rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Create your first agent
        </Link>
      </div>
    );
  }

  return (
    <>
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {agents.map((agent) => (
          <article
            key={agent.id}
            className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
                    <FlowAiIcon
                      name="agent"
                      className="h-4 w-4"
                    />
                  </span>

                  <h2 className="truncate font-semibold text-zinc-900">
                    {agent.name}
                  </h2>
                </div>

                <p className="mt-4 min-h-10 text-sm leading-5 text-zinc-500">
                  {agent.description ||
                    "No description provided."}
                </p>
              </div>

              <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600">
                {
                  statusLabel[
                    agent.status
                  ]
                }
              </span>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
              <span className="text-xs text-zinc-400">
                {agent.model_name}
              </span>

              <div className="flex items-center gap-2">
                <Link
                  href={`/agents/${agent.id}/chat`}
                  className="rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  Open Chat
                </Link>

                <Link
                  href={`/agents/${agent.id}`}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Edit
                </Link>

                <button
                  type="button"
                  disabled={
                    deletingId ===
                    agent.id
                  }
                  onClick={() =>
                    void removeAgent(
                      agent.id,
                    )
                  }
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  {deletingId ===
                  agent.id
                    ? "Deleting..."
                    : "Delete"}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}