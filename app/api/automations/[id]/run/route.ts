 import { NextResponse } from "next/server";

import { requireCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

import {
  searchSimilarChunks,
} from "@/lib/documents/search";

import {
  deepseek,
  DEEPSEEK_MODEL,
} from "@/lib/ai/deepseek";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

type AutomationAction = {
  type?: string;
  agent_id?: string;
  prompt?: string;
};

type SearchChunk = Awaited<
  ReturnType<typeof searchSimilarChunks>
>[number];

const TOP_K = 5;

function buildKnowledgeContext(
  chunks: SearchChunk[],
): string {
  if (chunks.length === 0) {
    return "No relevant information was found in the workspace documents.";
  }

  return chunks
    .map((chunk, index) => {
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

      if (pageStart !== null) {
        location =
          pageEnd !== null &&
          pageEnd !== pageStart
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
    })
    .join("\n\n---\n\n");
}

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

      if (pageStart !== null) {
        location =
          pageEnd !== null &&
          pageEnd !== pageStart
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
        page: pageStart,
        pageStart,
        pageEnd,
      };
    },
  );
}

export async function POST(
  _request: Request,
  context: RouteContext,
) {
  let runId: string | null =
    null;

  try {
    const {
      workspace,
      user,
    } =
      await requireCurrentWorkspace();

    const { id } =
      await context.params;

    const supabase =
      await createClient();

    /*
     * 1. Load automation
     */

    const {
      data: automation,
      error: automationError,
    } = await supabase
      .from("automations")
      .select(
        `
          id,
          workspace_id,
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
        "id",
        id,
      )
      .eq(
        "workspace_id",
        workspace.id,
      )
      .maybeSingle();

    if (automationError) {
      throw new Error(
        automationError.message,
      );
    }

    if (!automation) {
      return NextResponse.json(
        {
          error:
            "Automation not found.",
        },
        {
          status: 404,
        },
      );
    }

    /*
     * 2. Validate automation
     */

    if (
      automation.status ===
        "paused" ||
      automation.status ===
        "archived"
    ) {
      return NextResponse.json(
        {
          error:
            "This automation is not available.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * 3. Extract Agent action
     */

    const actions =
      Array.isArray(
        automation.actions,
      )
        ? (automation.actions as AutomationAction[])
        : [];

    const agentAction =
      actions.find(
        (action) =>
          action.type === "agent",
      );

    if (!agentAction) {
      return NextResponse.json(
        {
          error:
            "This automation does not have an Agent configured.",
        },
        {
          status: 400,
        },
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
      return NextResponse.json(
        {
          error:
            "This automation does not have a valid Agent.",
        },
        {
          status: 400,
        },
      );
    }

    if (!prompt) {
      return NextResponse.json(
        {
          error:
            "This automation does not have a task or prompt.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * 4. Load Agent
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
        workspace.id,
      )
      .maybeSingle();

    if (agentError) {
      throw new Error(
        agentError.message,
      );
    }

    if (!agent) {
      return NextResponse.json(
        {
          error:
            "Agent not found.",
        },
        {
          status: 404,
        },
      );
    }

    if (
      agent.status ===
        "paused" ||
      agent.status ===
        "archived"
    ) {
      return NextResponse.json(
        {
          error:
            "The selected Agent is not available.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * 5. Create persistent run
     */

    const {
      data: run,
      error: runError,
    } = await supabase
      .from("automation_runs")
      .insert({
        workspace_id:
          workspace.id,

        automation_id:
          automation.id,

        agent_id:
          agent.id,

        created_by:
          user.id,

        status:
          "running",

        prompt,

        started_at:
          new Date().toISOString(),
      })
      .select(
        "id, status, started_at",
      )
      .single();

    if (runError) {
      throw new Error(
        `Could not create automation run: ${runError.message}`,
      );
    }

    runId = run.id;

    /*
     * 6. Search workspace knowledge
     */

    const chunks =
      await searchSimilarChunks({
        workspaceId:
          workspace.id,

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
     * 7. Build Agent system prompt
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
     * 8. Execute DeepSeek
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
     * 9. Persist successful run
     */

    const completedAt =
      new Date().toISOString();

    const {
      error:
        updateRunError,
    } = await supabase
      .from("automation_runs")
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
        },
      })
      .eq(
        "id",
        runId,
      )
      .eq(
        "workspace_id",
        workspace.id,
      );

    if (updateRunError) {
      throw new Error(
        `Could not save automation result: ${updateRunError.message}`,
      );
    }

    return NextResponse.json({
      success: true,

      run: {
        id: runId,

        status:
          "completed",

        started_at:
          run.started_at,

        completed_at:
          completedAt,
      },

      automation: {
        id:
          automation.id,

        name:
          automation.name,
      },

      agent: {
        id:
          agent.id,

        name:
          agent.name,
      },

      prompt,

      result,

      sources,
    });
  } catch (error) {
    console.error(
      "Automation run failed",
      error,
    );

    /*
     * If a run was already created,
     * persist the failure.
     */

    if (runId) {
      try {
        const {
          workspace,
        } =
          await requireCurrentWorkspace();

        const supabase =
          await createClient();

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
            workspace.id,
          );
      } catch (
        persistenceError
      ) {
        console.error(
          "Could not persist automation failure",
          persistenceError,
        );
      }
    }

    const message =
      error instanceof Error
        ? error.message
        : "Could not run automation.";

    return NextResponse.json(
      {
        error:
          message,
      },
      {
        status:
          message ===
          "Authentication required."
            ? 401
            : 500,
      },
    );
  }
}