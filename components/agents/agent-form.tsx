 "use client";

import {
  FormEvent,
  useState,
} from "react";

import { useRouter } from "next/navigation";

type Agent = {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  status:
    | "draft"
    | "active"
    | "paused"
    | "archived";
  model_name: string;
};

type AgentFormProps = {
  agent?: Agent;
};

const DEEPSEEK_MODEL =
  "deepseek-v4-flash";

export function AgentForm({
  agent,
}: AgentFormProps) {
  const router =
    useRouter();

  const [
    name,
    setName,
  ] = useState(
    agent?.name ?? "",
  );

  const [
    description,
    setDescription,
  ] = useState(
    agent?.description ?? "",
  );

  const [
    systemPrompt,
    setSystemPrompt,
  ] = useState(
    agent?.system_prompt ??
      "",
  );

  const [
    modelName,
    setModelName,
  ] = useState(
    agent?.model_name ??
      DEEPSEEK_MODEL,
  );

  const [
    status,
    setStatus,
  ] =
    useState<
      Agent["status"]
    >(
      agent?.status ??
        "draft",
    );

  const [
    error,
    setError,
  ] = useState<
    string | null
  >(null);

  const [
    loading,
    setLoading,
  ] = useState(false);

  async function submit(
    event: FormEvent,
  ) {
    event.preventDefault();

    setLoading(true);
    setError(null);

    try {
      const response =
        await fetch(
          agent
            ? `/api/agents/${agent.id}`
            : "/api/agents",
          {
            method:
              agent
                ? "PATCH"
                : "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              name,
              description,
              system_prompt:
                systemPrompt,
              model_name:
                modelName,
              status,
            }),
          },
        );

      const payload =
        await response
          .json()
          .catch(
            () => ({}),
          );

      if (!response.ok) {
        throw new Error(
          payload.error ??
            "Could not save agent.",
        );
      }

      router.push(
        "/agents",
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save agent.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-8"
    >
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-6">
        <label>
          <span className="mb-2 block text-sm font-medium text-zinc-800">
            Name
          </span>

          <input
            required
            value={name}
            onChange={(
              event,
            ) =>
              setName(
                event.target
                  .value,
              )
            }
            placeholder="Research Assistant"
            className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          />
        </label>

        <label>
          <span className="mb-2 block text-sm font-medium text-zinc-800">
            Description
          </span>

          <input
            value={
              description
            }
            onChange={(
              event,
            ) =>
              setDescription(
                event.target
                  .value,
              )
            }
            placeholder="Helps the team research internal documents."
            className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          />
        </label>

        <label>
          <span className="mb-2 block text-sm font-medium text-zinc-800">
            System instructions
          </span>

          <textarea
            required
            rows={8}
            value={
              systemPrompt
            }
            onChange={(
              event,
            ) =>
              setSystemPrompt(
                event.target
                  .value,
              )
            }
            placeholder="You are a helpful AI teammate..."
            className="w-full resize-y rounded-xl border border-zinc-200 px-3.5 py-3 text-sm leading-6 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          />
        </label>

        <div className="grid gap-6 sm:grid-cols-2">
          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Model
            </span>

            <select
              value={
                modelName
              }
              onChange={(
                event,
              ) =>
                setModelName(
                  event.target
                    .value,
                )
              }
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
            >
              <option value="deepseek-v4-flash">
                DeepSeek V4 Flash
              </option>
            </select>

            <p className="mt-2 text-xs text-zinc-400">
              Used by this agent when generating responses.
            </p>
          </label>

          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Status
            </span>

            <select
              value={status}
              onChange={(
                event,
              ) =>
                setStatus(
                  event.target
                    .value as Agent["status"],
                )
              }
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
            >
              <option value="draft">
                Draft
              </option>

              <option value="active">
                Active
              </option>

              <option value="paused">
                Paused
              </option>

              <option value="archived">
                Archived
              </option>
            </select>
          </label>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() =>
            router.push(
              "/agents",
            )
          }
          className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={
            loading
          }
          className="rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? "Saving..."
            : agent
              ? "Save changes"
              : "Create agent"}
        </button>
      </div>
    </form>
  );
}