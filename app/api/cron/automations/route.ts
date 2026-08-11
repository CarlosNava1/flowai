 import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  searchSimilarChunks,
} from "@/lib/documents/search";

import {
  deepseek,
  DEEPSEEK_MODEL,
} from "@/lib/ai/deepseek";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOP_K = 5;

type ScheduleConfig = {
  frequency?:
    | "hourly"
    | "daily"
    | "weekly";
  time?: string;
  day_of_week?: string;
};

type AutomationAction = {
  type?: string;
  agent_id?: string;
  prompt?: string;
};

type SearchChunk = Awaited<
  ReturnType<typeof searchSimilarChunks>
>[number];

type Automation = {
  id: string;
  workspace_id: string;
  created_by: string;
  name: string;
  description: string | null;
  trigger_type: string;
  trigger_config: unknown;
  actions: unknown;
  enabled: boolean;
  status: string;
};

/*
 * Check whether an automation is due.
 */
function shouldRunNow(
  triggerConfig: unknown,
  now: Date,
) {
  if (
    !triggerConfig ||
    typeof triggerConfig !==
      "object" ||
    Array.isArray(
      triggerConfig,
    )
  ) {
    return false;
  }

  const config =
    triggerConfig as ScheduleConfig;

  const frequency =
    config.frequency;

  if (!frequency) {
    return false;
  }

  /*
   * Every hour
   *
   * Example:
   * 10:00
   * 11:00
   * 12:00
   */

  if (
    frequency === "hourly"
  ) {
    return (
      now.getUTCMinutes() ===
      0
    );
  }

  /*
   * Daily / weekly
   */

  if (!config.time) {
    return false;
  }

  const [
    hourString,
    minuteString,
  ] = config.time.split(":");

  const hour =
    Number(hourString);

  const minute =
    Number(minuteString);

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return false;
  }

  if (
    now.getUTCHours() !==
      hour ||
    now.getUTCMinutes() !==
      minute
  ) {
    return false;
  }

  if (
    frequency === "daily"
  ) {
    return true;
  }

  if (
    frequency === "weekly"
  ) {
    if (
      !config.day_of_week
    ) {
      return false;
    }

    const days = [
      "sunday",
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
    ];

    return (
      days[now.getUTCDay()] ===
      config.day_of_week.toLowerCase()
    );
  }

  return false;
}

/*
 * Calculate the unique scheduled timestamp
 * for this execution.
 *
 * This value is used together with
 * automation_id in the unique index:
 *
 * automation_id + scheduled_at
 */
function getScheduledAt(
  triggerConfig: unknown,
  now: Date,
): string | null {
  if (
    !triggerConfig ||
    typeof triggerConfig !==
      "object" ||
    Array.isArray(
      triggerConfig,
    )
  ) {
    return null;
  }

  const config =
    triggerConfig as ScheduleConfig;

  const frequency =
    config.frequency;

  if (!frequency) {
    return null;
  }

  /*
   * Hourly:
   *
   * 2026-08-11T15:00:00.000Z
   */

  if (
    frequency === "hourly"
  ) {
    return new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        now.getUTCHours(),
        0,
        0,
        0,
      ),
    ).toISOString();
  }

  if (!config.time) {
    return null;
  }

  const [
    hourString,
    minuteString,
  ] = config.time.split(":");

  const hour =
    Number(hourString);

  const minute =
    Number(minuteString);

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute)
  ) {
    return null;
  }

  /*
   * Daily / weekly:
   *
   * Use the current UTC date plus
   * the configured time.
   */

  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      hour,
      minute,
      0,
      0,
    ),
  ).toISOString();
}

/*
 * Build context from retrieved documents.
 */
function buildKnowledgeContext(
  chunks: SearchChunk[],
): string {
  if (
    chunks.length ===
    0
  ) {
    return "No relevant information was found in the workspace documents.";
  }

  return chunks
    .map(
      (
        chunk,
        index,
      ) => {
        const metadata =
          chunk.metadata ?? {};

        const pageStart =
          typeof metadata.page_start ===
          "number"
            ? metadata.page_start
            : null;

        const pageEnd =
          typeof metadata.page_end ===
          "number"
            ? metadata.page_end
            : null;

        let location = "";

        if (
          pageStart !==
          null
        ) {
          location =
            pageEnd !== null &&
            pageEnd !==
              pageStart
              ? `Pages ${pageStart}-${pageEnd}`
              : `Page ${pageStart}`;
        }

        return [
          `[SOURCE ${index + 1}]`,
          `Document: ${chunk.documentName}`,
          location
            ? `Location: ${location}`
            : "",
          `Content:\n${chunk.content}`,
        ]
          .filter(Boolean)
          .join("\n");
      },
    )
    .join(
      "\n\n---\n\n",
    );
}

/*
 * Convert retrieved chunks into
 * sources stored in automation_runs.
 */
function buildSources(
  chunks: SearchChunk[],
) {
  return chunks.map(
    (chunk) => {
      const metadata =
        chunk.metadata ?? {};

      const pageStart =
        typeof metadata.page_start ===
        "number"
          ? metadata.page_start
          : null;

      const pageEnd =
        typeof metadata.page_end ===
        "number"
          ? metadata.page_end
          : null;

      let location:
        | string
        | null = null;

      if (
        pageStart !== null
      ) {
        location =
          pageEnd !== null &&
          pageEnd !==
            pageStart
            ? `Pages ${pageStart}-${pageEnd}`
            : `Page ${pageStart}`;
      }

      return {
        documentId:
          chunk.documentId,

        documentName:
          chunk.documentName,

        chunkId:
          chunk.chunkId,

        similarity:
          chunk.similarity,

        metadata:
          chunk.metadata,

        location,

        page:
          pageStart,

        pageStart,

        pageEnd,
      };
    },
  );
}

/*
 * Execute one scheduled automation.
 */
async function executeAutomation(
  automation: Automation,
  scheduledAt: string,
) {
  const supabase =
    createAdminClient();

  let runId:
    | string
    | null = null;

  try {
    /*
     * Find Agent action.
     */

    const actions =
      Array.isArray(
        automation.actions,
      )
        ? (
            automation.actions as AutomationAction[]
          )
        : [];

    const agentAction =
      actions.find(
        (action) =>
          action.type ===
          "agent",
      );

    if (!agentAction) {
      throw new Error(
        "This automation does not have an Agent configured.",
      );
    }

    const agentId =
      typeof agentAction.agent_id ===
      "string"
        ? agentAction.agent_id
        : "";

    const prompt =
      typeof agentAction.prompt ===
      "string"
        ? agentAction.prompt.trim()
        : "";

    if (!agentId) {
      throw new Error(
        "This automation does not have a valid Agent.",
      );
    }

    if (!prompt) {
      throw new Error(
        "This automation does not have a task or prompt.",
      );
    }

    /*
     * Load Agent.
     */

    const {
      data: agent,
      error: agentError,
    } = await supabase
      .from("agents")
      .select(
        `
          id,
          workspace_id,
          name,
          description,
          system_prompt,
          status,
          model_name
        `,
      )
      .eq(
        "id",
        agentId,
      )
      .eq(
        "workspace_id",
        automation.workspace_id,
      )
      .maybeSingle();

    if (agentError) {
      throw new Error(
        agentError.message,
      );
    }

    if (!agent) {
      throw new Error(
        "Agent not found.",
      );
    }

    if (
      agent.status ===
        "paused" ||
      agent.status ===
        "archived"
    ) {
      throw new Error(
        "The selected Agent is not available.",
      );
    }

    /*
     * Create persistent run.
     *
     * IMPORTANT:
     *
     * The database has a unique index on:
     *
     * automation_id + scheduled_at
     *
     * Therefore two Cron requests trying
     * to execute the same scheduled interval
     * cannot create two runs.
     */

    const {
      data: run,
      error: runError,
    } = await supabase
      .from(
        "automation_runs",
      )
      .insert({
        workspace_id:
          automation.workspace_id,

        automation_id:
          automation.id,

        agent_id:
          agent.id,

        created_by:
          automation.created_by,

        status:
          "running",

        prompt,

        scheduled_at:
          scheduledAt,

        started_at:
          new Date().toISOString(),
      })
      .select(
        "id, status, started_at, scheduled_at",
      )
      .single();

    /*
     * 23505 = unique_violation
     *
     * This means another Cron invocation
     * already created the run for this
     * exact scheduled interval.
     */

    if (
      runError?.code ===
      "23505"
    ) {
      return {
        success: true,
        skipped: true,
        reason:
          "Already executed for this scheduled interval.",
        automation:
          automation.name,
        agent:
          agent.name,
        scheduledAt,
      };
    }

    if (runError) {
      throw new Error(
        `Could not create automation run: ${runError.message}`,
      );
    }

    runId = run.id;

    /*
     * Search workspace knowledge.
     */

    const chunks =
      await searchSimilarChunks({
        workspaceId:
          automation.workspace_id,

        query:
          prompt,

        limit:
          TOP_K,
      });

    const knowledgeContext =
      buildKnowledgeContext(
        chunks,
      );

    const sources =
      buildSources(
        chunks,
      );

    /*
     * Build Agent system prompt.
     */

    const systemPrompt = `
You are ${agent.name}, an AI teammate inside FlowAI.

Your role and behavior are defined by these instructions:

${agent.system_prompt}

IMPORTANT KNOWLEDGE RULES:

- Use the workspace document context as the primary source of truth when the task concerns workspace documents.
- Complete the automation task directly.
- Use the retrieved documents to support your answer.
- Do not invent facts that are not supported by the retrieved documents.
- If the available documents do not contain enough information, clearly say so.
- You may synthesize information across multiple documents.
- Do not mention embeddings, vector databases, chunks, retrieval pipelines or internal implementation details.
- Do not mention SOURCE labels in your answer.
- Always provide a natural-language answer.

Relevant workspace knowledge:

${knowledgeContext}
`.trim();

    /*
     * Execute DeepSeek.
     */

    const response =
      await deepseek.chat.completions.create(
        {
          model:
            DEEPSEEK_MODEL,

          messages: [
            {
              role:
                "system",

              content:
                systemPrompt,
            },

            {
              role:
                "user",

              content:
                prompt,
            },
          ],

          temperature:
            0.2,

          max_tokens:
            1500,

          stream:
            false,
        },
      );

    const result =
      response.choices[0]
        ?.message
        ?.content
        ?.trim();

    if (!result) {
      throw new Error(
        "The Agent returned an empty response.",
      );
    }

    /*
     * Persist successful run.
     */

    const completedAt =
      new Date().toISOString();

    const {
      error:
        updateRunError,
    } = await supabase
      .from(
        "automation_runs",
      )
      .update({
        status:
          "completed",

        result,

        sources,

        completed_at:
          completedAt,

        metadata: {
          model:
            DEEPSEEK_MODEL,

          agent_name:
            agent.name,

          source_count:
            sources.length,

          trigger:
            "cron",

          scheduled_at:
            scheduledAt,
        },
      })
      .eq(
        "id",
        runId,
      )
      .eq(
        "workspace_id",
        automation.workspace_id,
      );

    if (updateRunError) {
      throw new Error(
        `Could not save automation result: ${updateRunError.message}`,
      );
    }

    return {
      success: true,

      skipped: false,

      runId,

      automation:
        automation.name,

      agent:
        agent.name,

      scheduledAt,
    };
  } catch (error) {
    /*
     * If a run was already created,
     * mark it as failed.
     */

    if (runId) {
      await supabase
        .from(
          "automation_runs",
        )
        .update({
          status:
            "failed",

          error:
            error instanceof Error
              ? error.message
              : "Could not run automation.",

          completed_at:
            new Date().toISOString(),
        })
        .eq(
          "id",
          runId,
        )
        .eq(
          "workspace_id",
          automation.workspace_id,
        );
    }

    throw error;
  }
}

export async function GET(
  request: Request,
) {
  try {
    /*
     * Protect Cron endpoint.
     */

    const authHeader =
      request.headers.get(
        "authorization",
      );

    const cronSecret =
      process.env.CRON_SECRET;

    if (
      cronSecret &&
      authHeader !==
        `Bearer ${cronSecret}`
    ) {
      return NextResponse.json(
        {
          error:
            "Unauthorized.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase =
      createAdminClient();

    const now =
      new Date();

    /*
     * Find active scheduled
     * automations.
     */

    const {
      data: automations,
      error,
    } = await supabase
      .from(
        "automations",
      )
      .select(
        `
          id,
          workspace_id,
          created_by,
          name,
          description,
          trigger_type,
          trigger_config,
          actions,
          enabled,
          status
        `,
      )
      .eq(
        "trigger_type",
        "schedule",
      )
      .eq(
        "enabled",
        true,
      )
      .eq(
        "status",
        "active",
      );

    if (error) {
      throw new Error(
        `Could not load scheduled automations: ${error.message}`,
      );
    }

    /*
     * Find automations that are due.
     */

    const due =
      (
        automations ?? []
      ).filter(
        (automation) =>
          shouldRunNow(
            automation.trigger_config,
            now,
          ),
      );

    const results = [];

    /*
     * Execute due automations.
     */

    for (
      const automation of due
    ) {
      const scheduledAt =
        getScheduledAt(
          automation.trigger_config,
          now,
        );

      if (!scheduledAt) {
        results.push({
          automationId:
            automation.id,

          name:
            automation.name,

          status:
            "failed",

          error:
            "Could not calculate scheduled execution time.",
        });

        continue;
      }

      try {
        const result =
          await executeAutomation(
            automation,
            scheduledAt,
          );

        results.push({
          automationId:
            automation.id,

          name:
            automation.name,

          status:
            result.skipped
              ? "skipped"
              : "completed",

          result,
        });
      } catch (error) {
        results.push({
          automationId:
            automation.id,

          name:
            automation.name,

          status:
            "failed",

          error:
            error instanceof Error
              ? error.message
              : "Could not run automation.",
        });
      }
    }

    return NextResponse.json({
      success: true,

      checkedAt:
        now.toISOString(),

      checked:
        automations?.length ??
        0,

      due:
        due.length,

      results,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not process scheduled automations.";

    return NextResponse.json(
      {
        error: message,
      },
      {
        status: 500,
      },
    );
  }
}