 "use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Automation = {
  id: string;
  name: string;
  description: string | null;
  trigger_type: string;
  enabled: boolean;
  status: string;
  updated_at: string;
};

export function AutomationList({
  initial,
}: {
  initial: Automation[];
}) {
  const router = useRouter();

  async function remove(
    id: string,
  ) {
    if (
      !window.confirm(
        "Delete this automation?",
      )
    ) {
      return;
    }

    const response =
      await fetch(
        `/api/automations/${id}`,
        {
          method: "DELETE",
        },
      );

    if (!response.ok) {
      const payload =
        await response
          .json()
          .catch(
            () => ({}),
          );

      window.alert(
        payload.error ??
          "Could not delete automation.",
      );

      return;
    }

    router.refresh();
  }

  async function toggle(
    item: Automation,
  ) {
    const response =
      await fetch(
        `/api/automations/${item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            enabled:
              !item.enabled,
          }),
        },
      );

    if (!response.ok) {
      const payload =
        await response
          .json()
          .catch(
            () => ({}),
          );

      window.alert(
        payload.error ??
          "Could not update automation.",
      );

      return;
    }

    router.refresh();
  }

  if (initial.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-200 bg-white p-12 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-zinc-100 text-xl">
          ⚡
        </div>

        <h2 className="mt-4 text-lg font-semibold text-zinc-900">
          No automations yet
        </h2>

        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
          Create your first automation
          to run an Agent automatically
          according to your workflow.
        </p>

        <Link
          href="/automations/new"
          className="mt-6 inline-flex rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800"
        >
          New Automation
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {initial.map(
        (item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    ⚡
                  </span>

                  <h2 className="truncate font-semibold text-zinc-900">
                    {item.name}
                  </h2>
                </div>

                <p className="mt-4 min-h-10 text-sm leading-5 text-zinc-500">
                  {item.description ||
                    "No description provided."}
                </p>
              </div>

              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                  item.enabled
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-zinc-100 text-zinc-500"
                }`}
              >
                {item.enabled
                  ? "Enabled"
                  : "Disabled"}
              </span>
            </div>

            <div className="mt-5 grid gap-2 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
              <div className="flex items-center justify-between">
                <span>Trigger</span>

                <span className="font-medium capitalize text-zinc-700">
                  {item.trigger_type}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span>Status</span>

                <span className="font-medium capitalize text-zinc-700">
                  {item.status}
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Link
                href={`/automations/${item.id}`}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                Edit
              </Link>

              <button
                type="button"
                onClick={() =>
                  void toggle(item)
                }
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                {item.enabled
                  ? "Disable"
                  : "Enable"}
              </button>

              <button
                type="button"
                onClick={() =>
                  void remove(item.id)
                }
                className="rounded-xl px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
              >
                Delete
              </button>
            </div>
          </article>
        ),
      )}
    </div>
  );
}