 "use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Source = {
  documentName: string;
  location: string | null;
  similarity: number;
};

type RunResult = {
  success: boolean;
  automation: {
    id: string;
    name: string;
  };
  agent: {
    id: string;
    name: string;
  };
  prompt: string;
  result: string;
  sources: Source[];
};

export function AutomationRunButton({
  automationId,
}: {
  automationId: string;
}) {
  const router = useRouter();

  const [running, setRunning] =
    useState(false);

  const [result, setResult] =
    useState<RunResult | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  async function runAutomation() {
    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const response =
        await fetch(
          `/api/automations/${automationId}/run`,
          {
            method: "POST",
          },
        );

      const payload =
        await response
          .json()
          .catch(() => null);

      if (!response.ok) {
        throw new Error(
          payload?.error ??
            "Could not run automation.",
        );
      }

      setResult(payload);

      /*
       * Refresh the Server Component so
       * the execution history includes
       * the new run immediately.
       */
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not run automation.",
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={() =>
          void runAutomation()
        }
        disabled={running}
        className="inline-flex items-center rounded-xl bg-zinc-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {running
          ? "Running..."
          : "▶ Run now"}
      </button>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                Execution result
              </p>

              <h3 className="mt-1 text-lg font-semibold text-zinc-900">
                {result.agent.name}
              </h3>
            </div>

            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
              Completed
            </span>
          </div>

          <div className="mt-5">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
              Task
            </p>

            <p className="mt-2 text-sm leading-6 text-zinc-600">
              {result.prompt}
            </p>
          </div>

          <div className="mt-6 border-t border-zinc-100 pt-5">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
              Agent response
            </p>

            <div className="mt-3 rounded-xl bg-zinc-50 p-4">
              <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-700">
                {result.result}
              </p>
            </div>
          </div>

          {result.sources.length > 0 && (
            <div className="mt-6 border-t border-zinc-100 pt-5">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                Sources
              </p>

              <div className="mt-3 space-y-2">
                {result.sources.map(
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
        </div>
      )}
    </div>
  );
}