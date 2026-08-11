 import { getCurrentWorkspace } from "@/lib/auth/current-workspace";
import { createClient } from "@/lib/supabase/server";

import {
  searchSimilarChunks,
} from "@/lib/documents/search";

import {
  buildChatReplyStream,
} from "@/lib/chat/service";

import type {
  ChatMessage,
} from "@/types/chat";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 4_000;

type ChatRequestBody = {
  messages?: unknown;
  conversationId?: unknown;
};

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
    typeof value.content === "string"
  );
}

export async function POST(
  request: Request,
) {
  try {
    const payload =
      (await request.json()) as ChatRequestBody;

    const rawMessages =
      payload.messages;

    const conversationId =
      typeof payload.conversationId ===
        "string" &&
      payload.conversationId.trim()
        ? payload.conversationId.trim()
        : null;

    // --------------------------------------------------
    // Validate messages
    // --------------------------------------------------

    if (
      !Array.isArray(rawMessages) ||
      rawMessages.length === 0
    ) {
      return Response.json(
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
      return Response.json(
        {
          error: `A conversation can include up to ${MAX_MESSAGES} messages.`,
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
      return Response.json(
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
      return Response.json(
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
      return Response.json(
        {
          error: `Each message must be ${MAX_MESSAGE_LENGTH.toLocaleString()} characters or fewer.`,
        },
        {
          status: 400,
        },
      );
    }

    if (
      messages.at(-1)?.role !==
      "user"
    ) {
      return Response.json(
        {
          error:
            "The latest message must be from the user.",
        },
        {
          status: 400,
        },
      );
    }

    // --------------------------------------------------
    // Authentication / workspace
    // --------------------------------------------------

    const context =
      await getCurrentWorkspace();

    if (!context) {
      return Response.json(
        {
          error:
            "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const supabase =
      await createClient();

    // --------------------------------------------------
    // Conversation is required
    // --------------------------------------------------

    if (!conversationId) {
      return Response.json(
        {
          error:
            "A conversationId is required.",
        },
        {
          status: 400,
        },
      );
    }

    // --------------------------------------------------
    // Verify conversation belongs to workspace
    // --------------------------------------------------

    const {
      data: conversation,
      error:
        conversationError,
    } = await supabase
      .from("conversations")
      .select(
        `
          id,
          workspace_id,
          title
        `,
      )
      .eq(
        "id",
        conversationId,
      )
      .eq(
        "workspace_id",
        context.workspace.id,
      )
      .is(
        "archived_at",
        null,
      )
      .single();

    if (
      conversationError ||
      !conversation
    ) {
      return Response.json(
        {
          error:
            "Conversation not found.",
        },
        {
          status: 404,
        },
      );
    }

    // --------------------------------------------------
    // Latest user message
    // --------------------------------------------------

    const latestUserMessage =
      messages.at(-1);

    if (
      !latestUserMessage ||
      latestUserMessage.role !==
        "user"
    ) {
      return Response.json(
        {
          error:
            "The latest message must be from the user.",
        },
        {
          status: 400,
        },
      );
    }

    // --------------------------------------------------
    // Save USER message
    // --------------------------------------------------

    const {
      error:
        userMessageError,
    } = await supabase
      .from(
        "conversation_messages",
      )
      .insert({
        conversation_id:
          conversationId,

        workspace_id:
          context.workspace.id,

        role: "user",

        content:
          latestUserMessage.content,

        created_by:
          context.user.id,

        metadata: {},
      });

    if (userMessageError) {
      console.error(
        "Failed to save user message:",
        userMessageError,
      );

      return Response.json(
        {
          error:
            "Could not save your message.",
        },
        {
          status: 500,
        },
      );
    }

    // --------------------------------------------------
    // Automatically update title
    // --------------------------------------------------

    const currentTitle =
      typeof conversation.title ===
      "string"
        ? conversation.title
        : "";

    const isDefaultTitle =
      currentTitle ===
        "New Chat" ||
      currentTitle ===
        "New conversation" ||
      !currentTitle.trim();

    if (isDefaultTitle) {
      const generatedTitle =
        latestUserMessage.content
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80);

      if (generatedTitle) {
        await supabase
          .from("conversations")
          .update({
            title:
              generatedTitle,
          })
          .eq(
            "id",
            conversationId,
          )
          .eq(
            "workspace_id",
            context.workspace.id,
          );
      }
    }

    // --------------------------------------------------
    // RAG + DeepSeek streaming
    // --------------------------------------------------

    const result =
      await buildChatReplyStream({
        messages,

        workspaceId:
          context.workspace.id,

        searchChunks:
          searchSimilarChunks,

        topK: 5,
      });

    const encoder =
      new TextEncoder();

    const stream =
      new ReadableStream({
        async start(
          controller,
        ) {
          let assistantContent =
            "";

          try {
            // ------------------------------------------
            // Stream DeepSeek response
            // ------------------------------------------

            for await (
              const chunk of result.stream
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
                  }) + "\n",
                ),
              );
            }

            // ------------------------------------------
            // Save ASSISTANT message
            // ------------------------------------------

            if (
              assistantContent.trim()
            ) {
              const {
                error:
                  assistantMessageError,
              } = await supabase
                .from(
                  "conversation_messages",
                )
                .insert({
                  conversation_id:
                    conversationId,

                  workspace_id:
                    context.workspace.id,

                  role: "assistant",

                  content:
                    assistantContent,

                  created_by:
                    null,

                  model_name:
                    "deepseek-v4-flash",

                  metadata: {
                    sources:
                      result.sources,
                  },
                });

              if (
                assistantMessageError
              ) {
                console.error(
                  "Failed to save assistant message:",
                  assistantMessageError,
                );

                controller.enqueue(
                  encoder.encode(
                    JSON.stringify({
                      type:
                        "persistence_error",

                      error:
                        "The response was generated, but could not be saved to conversation history.",
                    }) + "\n",
                  ),
                );
              }
            }

            // ------------------------------------------
            // Sources
            // ------------------------------------------

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "sources",

                  sources:
                    result.sources,
                }) + "\n",
              ),
            );

            // ------------------------------------------
            // Conversation ID
            // ------------------------------------------

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "conversation",

                  conversationId,
                }) + "\n",
              ),
            );

            // ------------------------------------------
            // Done
            // ------------------------------------------

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "done",
                }) + "\n",
              ),
            );

            controller.close();
          } catch (error) {
            console.error(
              "DeepSeek streaming failed:",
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
                      : "FlowAI could not generate a response.",
                }) + "\n",
              ),
            );

            controller.close();
          }
        },
      });

    return new Response(
      stream,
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
        : "FlowAI could not generate a response. Please try again.";

    const status =
      message ===
      "Authentication required."
        ? 401
        : 500;

    console.error(
      "Chat request failed:",
      error,
    );

    return Response.json(
      {
        error: message,
      },
      {
        status,
      },
    );
  }
}