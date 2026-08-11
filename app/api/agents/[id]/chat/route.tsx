 import { NextResponse } from "next/server";

import {
  requireCurrentWorkspace,
} from "@/lib/auth/current-workspace";

import {
  createClient,
} from "@/lib/supabase/server";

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

type ChatMessage = {
  role:
    | "user"
    | "assistant";

  content: string;
};

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 4_000;
const TOP_K = 5;

function isChatMessage(
  value: unknown,
): value is ChatMessage {
  if (
    typeof value !== "object" ||
    value === null
  ) {
    return false;
  }

  return (
    "role" in value &&
    (
      value.role === "user" ||
      value.role === "assistant"
    ) &&
    "content" in value &&
    typeof value.content ===
      "string"
  );
}

function buildKnowledgeContext(
  chunks: Awaited<
    ReturnType<
      typeof searchSimilarChunks
    >
  >,
): string {
  if (
    chunks.length === 0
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
          pageStart !== null
        ) {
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
      },
    )
    .join(
      "\n\n---\n\n",
    );
}

function buildSources(
  chunks: Awaited<
    ReturnType<
      typeof searchSimilarChunks
    >
  >,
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

        page:
          pageStart,

        pageStart,

        pageEnd,
      };
    },
  );
}

export async function POST(
  request: Request,
  context: RouteContext,
) {
  try {
    const {
      workspace,
      user,
    } =
      await requireCurrentWorkspace();

    const {
      id: agentId,
    } = await context.params;

    const body =
      (await request.json()) as {
        messages?: unknown;
        conversationId?: unknown;
      };

    const rawMessages =
      body.messages;

    if (
      !Array.isArray(
        rawMessages,
      ) ||
      rawMessages.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "At least one message is required.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      rawMessages.length >
      MAX_MESSAGES
    ) {
      return NextResponse.json(
        {
          error:
            `A conversation can include up to ${MAX_MESSAGES} messages.`,
        },
        {
          status: 400,
        },
      );
    }

    if (
      !rawMessages.every(
        isChatMessage,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Messages must include a valid role and content.",
        },
        {
          status: 400,
        },
      );
    }

    const messages =
      rawMessages.map(
        ({
          role,
          content,
        }) => ({
          role,
          content:
            content.trim(),
        }),
      );

    if (
      messages.some(
        (message) =>
          !message.content,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Message content cannot be empty.",
        },
        {
          status: 400,
        },
      );
    }

    if (
      messages.some(
        (message) =>
          message.content.length >
          MAX_MESSAGE_LENGTH,
      )
    ) {
      return NextResponse.json(
        {
          error:
            `Each message must be ${MAX_MESSAGE_LENGTH.toLocaleString()} characters or fewer.`,
        },
        {
          status: 400,
        },
      );
    }

    if (
      messages.at(-1)
        ?.role !== "user"
    ) {
      return NextResponse.json(
        {
          error:
            "The latest message must be from the user.",
        },
        {
          status: 400,
        },
      );
    }

    const supabase =
      await createClient();

    /*
     * Load Agent.
     */
    const {
      data: agent,
      error: agentError,
    } =
      await supabase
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

    /*
     * Draft agents can be tested.
     */
    if (
      agent.status ===
        "paused" ||
      agent.status ===
        "archived"
    ) {
      return NextResponse.json(
        {
          error:
            "This agent is not available.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * Find or create conversation.
     */
    let conversationId =
      typeof body.conversationId ===
      "string"
        ? body.conversationId
        : null;

    if (
      conversationId
    ) {
      const {
        data: existingConversation,
        error:
          conversationError,
      } =
        await supabase
          .from("conversations")
          .select(
            "id, title, metadata",
          )
          .eq(
            "id",
            conversationId,
          )
          .eq(
            "workspace_id",
            workspace.id,
          )
          .eq(
            "metadata->>agent_id",
            agentId,
          )
          .maybeSingle();

      if (conversationError) {
        throw new Error(
          conversationError.message,
        );
      }

      if (
        !existingConversation
      ) {
        return NextResponse.json(
          {
            error:
              "Conversation not found for this agent.",
          },
          {
            status: 404,
          },
        );
      }
    } else {
      const firstMessage =
        messages.at(-1)!
          .content;

      const {
        data:
          newConversation,
        error:
          createConversationError,
      } =
        await supabase
          .from("conversations")
          .insert({
            workspace_id:
              workspace.id,

            created_by:
              user.id,

            title:
              firstMessage
                .replace(
                  /\s+/g,
                  " ",
                )
                .slice(
                  0,
                  80,
                ) ||
              "New Chat",

            metadata: {
              agent_id:
                agentId,

              agent_name:
                agent.name,
            },
          })
          .select(
            "id, title, metadata",
          )
          .single();

      if (
        createConversationError ||
        !newConversation
      ) {
        throw new Error(
          createConversationError
            ?.message ??
            "Could not create conversation.",
        );
      }

      conversationId =
        newConversation.id;
    }

    /*
     * Save the latest USER message.
     *
     * We only save the new user message here.
     * Previous messages already live in Supabase.
     */
    const latestUserMessage =
      messages.at(-1)!;

    const {
      error:
        userMessageError,
    } =
      await supabase
        .from(
          "conversation_messages",
        )
        .insert({
          conversation_id:
            conversationId,

          workspace_id:
            workspace.id,

          role: "user",

          content:
            latestUserMessage.content,

          created_by:
            user.id,

          model_name:
            null,

          metadata: {
            agent_id:
              agentId,
          },
        });

    if (
      userMessageError
    ) {
      throw new Error(
        userMessageError.message,
      );
    }

    /*
     * Load persistent history.
     */
    const {
      data:
        storedMessages,
      error:
        storedMessagesError,
    } =
      await supabase
        .from(
          "conversation_messages",
        )
        .select(
          `
            role,
            content
          `,
        )
        .eq(
          "conversation_id",
          conversationId,
        )
        .eq(
          "workspace_id",
          workspace.id,
        )
        .order(
          "created_at",
          {
            ascending: true,
          },
        )
        .limit(
          MAX_MESSAGES,
        );

    if (
      storedMessagesError
    ) {
      throw new Error(
        storedMessagesError.message,
      );
    }

    const conversationMessages =
      (
        storedMessages ??
        []
      ).map(
        (message) => ({
          role:
            message.role as
              | "user"
              | "assistant",

          content:
            message.content,
        }),
      );

    /*
     * RAG search.
     */
    const chunks =
      await searchSimilarChunks({
        workspaceId:
          workspace.id,

        query:
          latestUserMessage.content,

        limit:
          TOP_K,
      });

    const knowledgeContext =
      buildKnowledgeContext(
        chunks,
      );

    /*
     * Agent system prompt.
     */
    const systemPrompt = `
You are ${agent.name}, an AI teammate inside FlowAI.

Your role and behavior are defined by these instructions:

${agent.system_prompt}

IMPORTANT KNOWLEDGE RULES:

- Use the workspace document context as the primary source of truth when the user's question concerns workspace documents.
- Answer the user's question directly.
- Use the retrieved documents to support your answer.
- Do not invent facts that are not supported by the retrieved documents.
- If the available documents do not contain enough information, clearly say so.
- You may synthesize information across multiple documents.
- Do not mention embeddings, vector databases, chunks, retrieval pipelines or internal implementation details.
- Do not mention SOURCE labels in your answer.
- Do not answer with only a list of sources.
- Always provide a natural-language answer.

Relevant workspace knowledge:

${knowledgeContext}
`.trim();

    const deepSeekMessages = [
      {
        role:
          "system" as const,

        content:
          systemPrompt,
      },

      ...conversationMessages,
    ];

    /*
     * Stream DeepSeek.
     */
    const stream =
      await deepseek.chat.completions.create(
        {
          model:
            DEEPSEEK_MODEL,

          messages:
            deepSeekMessages,

          temperature:
            0.2,

          max_tokens:
            1200,

          stream:
            true,
        },
      );

    const encoder =
      new TextEncoder();

    const responseStream =
      new ReadableStream({
        async start(
          controller,
        ) {
          let assistantContent =
            "";

          try {
            /*
             * Send conversation ID.
             */
            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "conversation",

                  conversationId,
                }) +
                  "\n",
              ),
            );

            /*
             * Stream tokens.
             */
            for await (
              const chunk of stream
            ) {
              const content =
                chunk.choices[0]
                  ?.delta
                  ?.content;

              if (!content) {
                continue;
              }

              assistantContent +=
                content;

              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    type:
                      "token",

                    content,
                  }) +
                    "\n",
                ),
              );
            }

            /*
             * Save assistant response.
             */
            if (
              assistantContent.trim()
            ) {
              const {
                error:
                  assistantMessageError,
              } =
                await supabase
                  .from(
                    "conversation_messages",
                  )
                  .insert({
                    conversation_id:
                      conversationId,

                    workspace_id:
                      workspace.id,

                    role:
                      "assistant",

                    content:
                      assistantContent,

                    created_by:
                      null,

                    model_name:
                      DEEPSEEK_MODEL,

                    metadata: {
                      agent_id:
                        agentId,

                      sources:
                        buildSources(
                          chunks,
                        ),
                    },
                  });

              if (
                assistantMessageError
              ) {
                console.error(
                  "Failed to persist agent response",
                  assistantMessageError,
                );

                controller.enqueue(
                  encoder.encode(
                    JSON.stringify({
                      type:
                        "persistence_error",

                      error:
                        "The response was generated but could not be saved to history.",
                    }) +
                      "\n",
                  ),
                );
              }
            }

            /*
             * Update conversation.
             */
            await supabase
              .from(
                "conversations",
              )
              .update({
                updated_at:
                  new Date().toISOString(),
              })
              .eq(
                "id",
                conversationId,
              )
              .eq(
                "workspace_id",
                workspace.id,
              );

            /*
             * Send sources.
             */
            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "sources",

                  sources:
                    buildSources(
                      chunks,
                    ),
                }) +
                  "\n",
              ),
            );

            /*
             * Done.
             */
            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "done",

                  conversationId,
                }) +
                  "\n",
              ),
            );

            controller.close();
          } catch (error) {
            console.error(
              "Agent streaming failed",
              error,
            );

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "error",

                  error:
                    error instanceof
                    Error
                      ? error.message
                      : "Agent could not generate a response.",
                }) +
                  "\n",
              ),
            );

            controller.close();
          }
        },
      });

    return new Response(
      responseStream,
      {
        headers: {
          "Content-Type":
            "application/x-ndjson; charset=utf-8",

          "Cache-Control":
            "no-cache, no-transform",

          Connection:
            "keep-alive",
        },
      },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Agent could not generate a response.";

    console.error(
      "Agent chat request failed",
      error,
    );

    return NextResponse.json(
      {
        error: message,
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