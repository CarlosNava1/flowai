"use client";

import { useState } from "react";

type AutomationRun = {
  id: string;
  status: "running" | "completed" | "failed";
  prompt: string;
  result: string | null;
  error: string | null;
  started_at: string;
  completed_at: string | null;
  created_at: string;
  agent: {
    id: string;
    name: string;
  } | null;
  sources: Array<{
    documentName?: string;
    location?: string | null;
    similarity?: number;
  }>;
};

function formatDate(
  value: string,
) {
  return new Intl.DateTimeFormat(
    "es-ES",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(new Date(value));
}

function statusLabel(
  status: AutomationRun["status"],
) {
  if (status === "completed") {
    return "Completed";
  }

  if (status === "failed") {
    return "Failed";
  }

  return "Running";
}

export function AutomationRunHistory({
  initialRuns,
}: {
  initialRuns: AutomationRun[];
}) {
  const [runs, setRuns] =
    useState(initialRuns);

  const [selectedRunId, setSelectedRunId] =
    useState<string | null>(
      initialRuns[0]?.id ?? null,
    );

  const selectedRun =
    runs.find(
      (run) =>
        run.id === selectedRunId,
    ) ?? null;

  if (runs.length === 0) {
    return (
      <section className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6">
        <div>
          <p className="text-sm font-medium text-violet-600">
            History
          </p>

          <h2 className="mt-1 text-xl font-semibold text-zinc-950">
            Execution history
          </h2>

          <p className="mt-2 text-sm leading-6 text-zinc-500">
            Runs of this automation will
            appear here after you execute it.
          </p>
        </div>

        <div className="mt-6 rounded-xl bg-zinc-50 px-4 py-8 text-center">
          <p className="text-sm text-zinc-500">
            No executions yet.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-8">
      <div className="mb-5">
        <p className="text-sm font-medium text-violet-600">
          History
        </p>

        <h2 className="mt-1 text-xl font-semibold text-zinc-950">
          Execution history
        </h2>

        <p className="mt-2 text-sm leading-6 text-zinc-500">
          Previous executions of this
          automation.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-2">
          {runs.map((run) => {
            const selected =
              run.id ===
              selectedRunId;

            return (
              <button
                key={run.id}
                type="button"
                onClick={() =>
                  setSelectedRunId(
                    run.id,
                  )
                }
                className={`w-full rounded-xl border p-4 text-left transition ${
                  selected
                    ? "border-zinc-900 bg-zinc-50"
                    : "border-zinc-200 bg-white hover:bg-zinc-50"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`rounded-full px-2 py-1 text-[11px] font-medium ${
                      run.status ===
                      "completed"
                        ? "bg-emerald-50 text-emerald-700"
                        : run.status ===
                            "failed"
                          ? "bg-red-50 text-red-700"
                          : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {statusLabel(
                      run.status,
                    )}
                  </span>

                  <span className="text-[11px] text-zinc-400">
                    {formatDate(
                      run.created_at,
                    )}
                  </span>
                </div>

                <p className="mt-3 line-clamp-3 text-sm leading-5 text-zinc-700">
                  {run.prompt}
                </p>

                {run.agent && (
                  <p className="mt-3 text-xs text-zinc-400">
                    Agent:{" "}
                    {run.agent.name}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-6">
          {!selectedRun ? (
            <div className="flex min-h-[300px] items-center justify-center text-sm text-zinc-500">
              Select an execution.
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-4 border-b border-zinc-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                    Execution
                  </p>

                  <h3 className="mt-1 text-lg font-semibold text-zinc-900">
                    {selectedRun.agent
                      ?.name ??
                      "Agent"}
                  </h3>

                  <p className="mt-1 text-xs text-zinc-400">
                    {formatDate(
                      selectedRun.created_at,
                    )}
                  </p>
                </div>

                <span
                  className={`w-fit rounded-full px-3 py-1.5 text-xs font-medium ${
                    selectedRun.status ===
                    "completed"
                      ? "bg-emerald-50 text-emerald-700"
                      : selectedRun.status ===
                          "failed"
                        ? "bg-red-50 text-red-700"
                        : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {statusLabel(
                    selectedRun.status,
                  )}
                </span>
              </div>

              <div className="mt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                  Task
                </p>

                <div className="mt-2 rounded-xl bg-zinc-50 p-4">
                  <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                    {selectedRun.prompt}
                  </p>
                </div>
              </div>

              {selectedRun.status ===
                "completed" &&
                selectedRun.result && (
                  <div className="mt-6">
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                      Agent response
                    </p>

                    <div className="mt-2 rounded-xl bg-zinc-50 p-4">
                      <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-700">
                        {
                          selectedRun.result
                        }
                      </p>
                    </div>
                  </div>
                )}

              {selectedRun.status ===
                "failed" &&
                selectedRun.error && (
                  <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-red-500">
                      Error
                    </p>

                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-red-700">
                      {
                        selectedRun.error
                      }
                    </p>
                  </div>
                )}

              {selectedRun.sources &&
                selectedRun.sources.length >
                  0 && (
                  <div className="mt-6 border-t border-zinc-100 pt-5">
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                      Sources
                    </p>

                    <div className="mt-3 space-y-2">
                      {selectedRun.sources.map(
                        (
                          source,
                          index,
                        ) => (
                          <div
                            key={`${source.documentName}-${index}`}
                            className="rounded-xl bg-zinc-50 px-4 py-3"
                          >
                            <p className="text-sm font-medium text-zinc-800">
                              {
                                source.documentName
                              }
                            </p>

                            {source.location && (
                              <p className="mt-1 text-xs text-zinc-500">
                                {
                                  source.location
                                }
                              </p>
                            )}
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                )}

              <div className="mt-6 border-t border-zinc-100 pt-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                      Started
                    </p>

                    <p className="mt-1 text-sm text-zinc-700">
                      {formatDate(
                        selectedRun.started_at,
                      )}
                    </p>
                  </div>

                  {selectedRun.completed_at && (
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                        Completed
                      </p>

                      <p className="mt-1 text-sm text-zinc-700">
                        {formatDate(
                          selectedRun.completed_at,
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}