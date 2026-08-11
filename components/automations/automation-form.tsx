 "use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Agent = {
  id: string;
  name: string;
  description: string | null;
  status: "draft" | "active" | "paused" | "archived";
  model_name: string;
};

type ScheduleConfig = {
  frequency: "hourly" | "daily" | "weekly";
  time: string;
  day_of_week: string;
};

export type AutomationFormValue = {
  id?: string;
  name: string;
  description: string;
  trigger_type: string;
  trigger_config?: ScheduleConfig;
  enabled: boolean;
  status: "draft" | "active" | "paused" | "archived";
  agent_id?: string;
  prompt?: string;
};

type AutomationFormProps = {
  initial?: AutomationFormValue;
};

const defaultSchedule: ScheduleConfig = {
  frequency: "daily",
  time: "09:00",
  day_of_week: "monday",
};

export function AutomationForm({
  initial,
}: AutomationFormProps) {
  const router = useRouter();

  const [form, setForm] =
    useState<AutomationFormValue>(
      initial ?? {
        name: "",
        description: "",
        trigger_type: "manual",
        trigger_config:
          defaultSchedule,
        enabled: true,
        status: "draft",
        agent_id: "",
        prompt: "",
      },
    );

  const [schedule, setSchedule] =
    useState<ScheduleConfig>(
      initial?.trigger_config ??
        defaultSchedule,
    );

  const [agents, setAgents] =
    useState<Agent[]>([]);

  const [loadingAgents, setLoadingAgents] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [saving, setSaving] =
    useState(false);

  /*
   * Load workspace agents.
   */
  useEffect(() => {
    async function loadAgents() {
      try {
        setLoadingAgents(true);

        const response =
          await fetch("/api/agents", {
            method: "GET",
            cache: "no-store",
          });

        const payload =
          (await response.json()) as {
            agents?: Agent[];
            error?: string;
          };

        if (!response.ok) {
          throw new Error(
            payload.error ??
              "Could not load agents.",
          );
        }

        setAgents(
          payload.agents ?? [],
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load agents.",
        );
      } finally {
        setLoadingAgents(false);
      }
    }

    void loadAgents();
  }, []);

  function updateSchedule(
    changes: Partial<ScheduleConfig>,
  ) {
    setSchedule((current) => ({
      ...current,
      ...changes,
    }));
  }

  async function submit(
    event: React.FormEvent,
  ) {
    event.preventDefault();

    setError(null);
    setSaving(true);

    try {
      if (!form.agent_id) {
        throw new Error(
          "Please select an agent.",
        );
      }

      if (!form.prompt?.trim()) {
        throw new Error(
          "Please define what the agent should do.",
        );
      }

      if (
        form.trigger_type ===
          "schedule" &&
        !schedule.time
      ) {
        throw new Error(
          "Please select a schedule time.",
        );
      }

      /*
       * The Agent configuration is stored
       * inside the actions JSONB.
       */
      const actions = [
        {
          type: "agent",
          agent_id:
            form.agent_id,
          prompt:
            form.prompt.trim(),
        },
      ];

      const body = {
        name: form.name.trim(),

        description:
          form.description.trim(),

        trigger_type:
          form.trigger_type,

        /*
         * Store schedule configuration
         * in trigger_config.
         */
        trigger_config:
          form.trigger_type ===
          "schedule"
            ? schedule
            : {},

        enabled:
          form.enabled,

        status:
          form.status,

        actions,
      };

      const response =
        await fetch(
          form.id
            ? `/api/automations/${form.id}`
            : "/api/automations",
          {
            method: form.id
              ? "PATCH"
              : "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify(
              body,
            ),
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
            "Could not save automation.",
        );
      }

      router.push(
        "/automations",
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save automation.",
      );

      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-8"
    >
      {/* BASIC INFORMATION */}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="mb-6">
          <h2 className="font-semibold text-zinc-900">
            Automation
          </h2>

          <p className="mt-1 text-sm text-zinc-500">
            Define what this automation is
            called and what it does.
          </p>
        </div>

        <div className="grid gap-6">
          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Name
            </span>

            <input
              required
              value={form.name}
              onChange={(event) =>
                setForm({
                  ...form,
                  name:
                    event.target.value,
                })
              }
              className="w-full rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
              placeholder="Daily knowledge analysis"
            />
          </label>

          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Description
            </span>

            <textarea
              value={form.description}
              onChange={(event) =>
                setForm({
                  ...form,
                  description:
                    event.target.value,
                })
              }
              rows={4}
              className="w-full resize-none rounded-xl border border-zinc-200 px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
              placeholder="What should this automation do?"
            />
          </label>
        </div>
      </section>

      {/* AGENT */}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="mb-6">
          <p className="text-sm font-medium text-violet-600">
            AI teammate
          </p>

          <h2 className="mt-1 font-semibold text-zinc-900">
            Agent
          </h2>

          <p className="mt-1 text-sm text-zinc-500">
            Choose which Agent should execute
            this automation.
          </p>
        </div>

        <div className="grid gap-6">
          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Agent
            </span>

            <select
              required
              value={
                form.agent_id ?? ""
              }
              disabled={
                loadingAgents
              }
              onChange={(event) =>
                setForm({
                  ...form,
                  agent_id:
                    event.target.value,
                })
              }
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100 disabled:bg-zinc-50"
            >
              <option value="">
                {loadingAgents
                  ? "Loading agents..."
                  : agents.length ===
                      0
                    ? "No agents available"
                    : "Select an agent"}
              </option>

              {agents.map(
                (agent) => (
                  <option
                    key={agent.id}
                    value={agent.id}
                  >
                    {agent.name}
                    {" — "}
                    {agent.model_name}
                  </option>
                ),
              )}
            </select>

            {!loadingAgents &&
              agents.length ===
                0 && (
                <p className="mt-2 text-xs text-amber-600">
                  Create an Agent first
                  before creating an
                  automation.
                </p>
              )}
          </label>

          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Task / Prompt
            </span>

            <textarea
              required
              rows={7}
              value={
                form.prompt ?? ""
              }
              onChange={(event) =>
                setForm({
                  ...form,
                  prompt:
                    event.target.value,
                })
              }
              className="w-full resize-y rounded-xl border border-zinc-200 px-3.5 py-3 text-sm leading-6 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
              placeholder="Analyze the workspace documents and summarize the most important findings."
            />

            <p className="mt-2 text-xs leading-5 text-zinc-400">
              This instruction will be given to
              the selected Agent when the
              automation runs.
            </p>
          </label>
        </div>
      </section>

      {/* TRIGGER */}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="mb-6">
          <h2 className="font-semibold text-zinc-900">
            Trigger
          </h2>

          <p className="mt-1 text-sm text-zinc-500">
            Define how this automation will
            be started.
          </p>
        </div>

        <label>
          <span className="mb-2 block text-sm font-medium text-zinc-800">
            Trigger type
          </span>

          <select
            value={
              form.trigger_type
            }
            onChange={(event) =>
              setForm({
                ...form,
                trigger_type:
                  event.target.value,
              })
            }
            className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          >
            <option value="manual">
              Manual
            </option>

            <option value="schedule">
              Schedule
            </option>

            <option value="event">
              Event
            </option>

            <option value="webhook">
              Webhook
            </option>
          </select>
        </label>

        {/* SCHEDULE */}

        {form.trigger_type ===
          "schedule" && (
          <div className="mt-5 rounded-2xl border border-zinc-200 bg-zinc-50 p-5">
            <div className="mb-5">
              <p className="text-sm font-semibold text-zinc-900">
                Schedule
              </p>

              <p className="mt-1 text-xs leading-5 text-zinc-500">
                Choose when this automation
                should run automatically.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              {/* FREQUENCY */}

              <label>
                <span className="mb-2 block text-sm font-medium text-zinc-800">
                  Frequency
                </span>

                <select
                  value={
                    schedule.frequency
                  }
                  onChange={(event) =>
                    updateSchedule({
                      frequency:
                        event.target
                          .value as ScheduleConfig["frequency"],
                    })
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                >
                  <option value="hourly">
                    Every hour
                  </option>

                  <option value="daily">
                    Every day
                  </option>

                  <option value="weekly">
                    Every week
                  </option>
                </select>
              </label>

              {/* TIME */}

              <label>
                <span className="mb-2 block text-sm font-medium text-zinc-800">
                  Time
                </span>

                <input
                  type="time"
                  value={
                    schedule.time
                  }
                  onChange={(event) =>
                    updateSchedule({
                      time:
                        event.target
                          .value,
                    })
                  }
                  disabled={
                    schedule.frequency ===
                    "hourly"
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-400"
                />
              </label>
            </div>

            {/* DAY */}

            {schedule.frequency ===
              "weekly" && (
              <label className="mt-5 block">
                <span className="mb-2 block text-sm font-medium text-zinc-800">
                  Day of week
                </span>

                <select
                  value={
                    schedule.day_of_week
                  }
                  onChange={(event) =>
                    updateSchedule({
                      day_of_week:
                        event.target
                          .value,
                    })
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                >
                  <option value="monday">
                    Monday
                  </option>

                  <option value="tuesday">
                    Tuesday
                  </option>

                  <option value="wednesday">
                    Wednesday
                  </option>

                  <option value="thursday">
                    Thursday
                  </option>

                  <option value="friday">
                    Friday
                  </option>

                  <option value="saturday">
                    Saturday
                  </option>

                  <option value="sunday">
                    Sunday
                  </option>
                </select>
              </label>
            )}

            {/* SUMMARY */}

            <div className="mt-5 rounded-xl border border-violet-100 bg-white px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                Schedule summary
              </p>

              <p className="mt-1 text-sm text-zinc-700">
                {schedule.frequency ===
                  "hourly" &&
                  "Runs every hour."}

                {schedule.frequency ===
                  "daily" &&
                  `Runs every day at ${schedule.time}.`}

                {schedule.frequency ===
                  "weekly" &&
                  `Runs every ${schedule.day_of_week} at ${schedule.time}.`}
              </p>
            </div>
          </div>
        )}

        {/* EVENT */}

        {form.trigger_type ===
          "event" && (
          <div className="mt-5 rounded-xl bg-zinc-50 p-4">
            <p className="text-sm font-medium text-zinc-800">
              Event trigger
            </p>

            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Event-based execution will be
              connected in the next step.
            </p>
          </div>
        )}

        {/* WEBHOOK */}

        {form.trigger_type ===
          "webhook" && (
          <div className="mt-5 rounded-xl bg-zinc-50 p-4">
            <p className="text-sm font-medium text-zinc-800">
              Webhook
            </p>

            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Webhook execution will be
              connected in the next step.
            </p>
          </div>
        )}
      </section>

      {/* STATUS */}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="mb-6">
          <h2 className="font-semibold text-zinc-900">
            Status
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <label>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Status
            </span>

            <select
              value={form.status}
              onChange={(event) =>
                setForm({
                  ...form,
                  status:
                    event.target
                      .value as AutomationFormValue["status"],
                })
              }
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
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

          <div>
            <span className="mb-2 block text-sm font-medium text-zinc-800">
              Enabled
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    enabled:
                      !form.enabled,
                  })
                }
                className={`relative h-6 w-11 rounded-full transition ${
                  form.enabled
                    ? "bg-zinc-950"
                    : "bg-zinc-200"
                }`}
                aria-pressed={
                  form.enabled
                }
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
                    form.enabled
                      ? "left-6"
                      : "left-1"
                  }`}
                />
              </button>

              <span className="text-sm text-zinc-500">
                Allow this automation
                to be active.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ERROR */}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* ACTIONS */}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() =>
            router.push(
              "/automations",
            )
          }
          className="rounded-xl border border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={
            saving ||
            loadingAgents ||
            agents.length === 0
          }
          className="rounded-xl bg-zinc-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving
            ? "Saving..."
            : form.id
              ? "Save changes"
              : "Create automation"}
        </button>
      </div>
    </form>
  );
}