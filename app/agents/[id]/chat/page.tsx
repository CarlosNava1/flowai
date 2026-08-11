 "use client";

import Link from "next/link";
import {
  useEffect,
  useState,
} from "react";
import { useParams } from "next/navigation";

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

type Message = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};

type Source = {
  documentId: string;
  documentName: string;
  chunkId: string;
  similarity: number;
  metadata: Record<string, unknown> | null;
  location?: string | null;
};

type Conversation = {
  id: string;
  workspace_id: string;
  created_by: string;
  title: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  metadata: Record<string, unknown> | null;
};

type ConversationMessage = {
  id: string;
  conversation_id: string;
  workspace_id: string;
  role: "user" | "assistant";
  content: string;
  created_by: string | null;
  created_at: string;
  token_count: number | null;
  model_name: string | null;
  metadata: Record<string, unknown> | null;
};

type StreamEvent = {
  type?: string;
  content?: string;
  sources?: Source[];
  error?: string;
  conversationId?: string;
};

type ConversationsResponse = {
  agent?: Agent;
  conversations?: Conversation[];
  error?: string;
};

type ConversationResponse = {
  conversation?: Conversation;
  messages?: ConversationMessage[];
  error?: string;
};

function extractSources(
  metadata:
    | Record<string, unknown>
    | null
    | undefined,
): Source[] {
  if (!metadata) {
    return [];
  }

  const sources =
    metadata.sources;

  if (!Array.isArray(sources)) {
    return [];
  }

  return sources.filter(
    (source): source is Source => {
      if (
        typeof source !==
          "object" ||
        source === null
      ) {
        return false;
      }

      return (
        "documentId" in source &&
        typeof source.documentId ===
          "string" &&
        "documentName" in source &&
        typeof source.documentName ===
          "string" &&
        "chunkId" in source &&
        typeof source.chunkId ===
          "string" &&
        "similarity" in source &&
        typeof source.similarity ===
          "number"
      );
    },
  );
}

function formatConversationDate(
  date: string,
): string {
  const value =
    new Date(date);

  const now = new Date();

  if (
    value.toDateString() ===
    now.toDateString()
  ) {
    return value.toLocaleTimeString(
      [],
      {
        hour: "2-digit",
        minute: "2-digit",
      },
    );
  }

  const yesterday =
    new Date(now);

  yesterday.setDate(
    yesterday.getDate() - 1,
  );

  if (
    value.toDateString() ===
    yesterday.toDateString()
  ) {
    return "Yesterday";
  }

  return value.toLocaleDateString(
    [],
    {
      day: "2-digit",
      month: "short",
    },
  );
}

export default function AgentChatPage() {
  const params = useParams();

  const agentId =
    typeof params.id ===
    "string"
      ? params.id
      : "";

  const [
    agent,
    setAgent,
  ] = useState<Agent | null>(
    null,
  );

  const [
    conversations,
    setConversations,
  ] = useState<
    Conversation[]
  >([]);

  const [
    activeConversationId,
    setActiveConversationId,
  ] = useState<
    string | null
  >(null);

  const [
    messages,
    setMessages,
  ] = useState<Message[]>(
    [],
  );

  const [
    input,
    setInput,
  ] = useState("");

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    loadingHistory,
    setLoadingHistory,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState<string | null>(
    null,
  );

  const [
    sources,
    setSources,
  ] = useState<Source[]>(
    [],
  );

  /*
   * Load Agent + conversations
   */
  useEffect(() => {
    if (!agentId) {
      return;
    }

    async function load() {
      try {
        setLoadingHistory(true);
        setError(null);

        const response =
          await fetch(
            `/api/agents/${agentId}/conversations`,
            {
              method: "GET",
              cache: "no-store",
            },
          );

        const payload =
          (await response.json()) as ConversationsResponse;

        if (!response.ok) {
          throw new Error(
            payload.error ??
              "Could not load agent conversations.",
          );
        }

        if (payload.agent) {
          setAgent(
            payload.agent,
          );
        }

        const loadedConversations =
          payload.conversations ??
          [];

        setConversations(
          loadedConversations,
        );

        /*
         * Automatically open the
         * most recent conversation.
         */
        if (
          loadedConversations.length >
          0
        ) {
          await openConversation(
            loadedConversations[0]
              .id,
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load agent.",
        );
      } finally {
        setLoadingHistory(
          false,
        );
      }
    }

    void load();
  }, [agentId]);

  /*
   * Create a new conversation.
   */
  async function createConversation(
    title = "New Chat",
  ): Promise<Conversation> {
    const response =
      await fetch(
        `/api/agents/${agentId}/conversations`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            title,
          }),
        },
      );

    const payload =
      (await response.json()) as {
        conversation?: Conversation;
        error?: string;
      };

    if (
      !response.ok ||
      !payload.conversation
    ) {
      throw new Error(
        payload.error ??
          "Could not create conversation.",
      );
    }

    const conversation =
      payload.conversation;

    setConversations(
      (current) => [
        conversation,
        ...current.filter(
          (item) =>
            item.id !==
            conversation.id,
        ),
      ],
    );

    setActiveConversationId(
      conversation.id,
    );

    setMessages([]);

    setSources([]);

    return conversation;
  }

  /*
   * Open an existing conversation.
   *
   * We use the generic conversation
   * endpoint because it already knows
   * how to return the messages.
   */
  async function openConversation(
    conversationId: string,
  ) {
    if (loading) {
      return;
    }

    try {
      setError(null);
      setLoadingHistory(true);

      const response =
        await fetch(
          `/api/conversations/${conversationId}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

      const payload =
        (await response.json()) as ConversationResponse;

      if (!response.ok) {
        throw new Error(
          payload.error ??
            "Could not load conversation.",
        );
      }

      const loadedMessages =
        (
          payload.messages ??
          []
        ).map(
          (message) => ({
            id: message.id,
            role: message.role,
            content:
              message.content,
            sources:
              message.role ===
              "assistant"
                ? extractSources(
                    message.metadata,
                  )
                : undefined,
          }),
        );

      setMessages(
        loadedMessages,
      );

      setSources([]);

      setActiveConversationId(
        conversationId,
      );

      if (
        payload.conversation
      ) {
        setConversations(
          (current) => [
            payload.conversation!,
            ...current.filter(
              (item) =>
                item.id !==
                conversationId,
            ),
          ],
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load conversation.",
      );
    } finally {
      setLoadingHistory(
        false,
      );
    }
  }

  /*
   * New Chat.
   */
  async function startNewChat() {
    if (loading) {
      return;
    }

    try {
      setError(null);

      await createConversation();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create conversation.",
      );
    }
  }

  /*
   * Send message.
   */
  async function sendMessage() {
    const content =
      input.trim();

    if (
      !content ||
      loading ||
      !agentId
    ) {
      return;
    }

    try {
      setError(null);
      setSources([]);
      setInput("");
      setLoading(true);

      /*
       * If there is no active
       * conversation, create one
       * automatically.
       */
      let conversationId =
        activeConversationId;

      if (!conversationId) {
        const conversation =
          await createConversation(
            content.slice(
              0,
              80,
            ),
          );

        conversationId =
          conversation.id;
      }

      const userMessage: Message =
        {
          id: crypto.randomUUID(),
          role: "user",
          content,
        };

      /*
       * IMPORTANT:
       *
       * We send only the current
       * conversation history that
       * is already displayed.
       *
       * The backend will load the
       * persistent history from DB.
       */
      const nextMessages = [
        ...messages,
        userMessage,
      ];

      const assistantMessage:
        Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "",
        };

      setMessages([
        ...nextMessages,
        assistantMessage,
      ]);

      const response =
        await fetch(
          `/api/agents/${agentId}/chat`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              conversationId,
              messages:
                nextMessages.map(
                  ({
                    role,
                    content:
                      messageContent,
                  }) => ({
                    role,
                    content:
                      messageContent,
                  }),
                ),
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

        throw new Error(
          payload.error ??
            "Agent could not generate a response.",
        );
      }

      if (!response.body) {
        throw new Error(
          "The server returned an empty response.",
        );
      }

      const reader =
        response.body.getReader();

      const decoder =
        new TextDecoder();

      let buffer = "";

      let assistantContent =
        "";

      while (true) {
        const {
          value,
          done,
        } =
          await reader.read();

        if (done) {
          break;
        }

        buffer +=
          decoder.decode(
            value,
            {
              stream: true,
            },
          );

        const lines =
          buffer.split("\n");

        buffer =
          lines.pop() ?? "";

        for (
          const line of lines
        ) {
          const trimmed =
            line.trim();

          if (!trimmed) {
            continue;
          }

          let event:
            | StreamEvent
            | null = null;

          try {
            event =
              JSON.parse(
                trimmed,
              ) as StreamEvent;
          } catch {
            continue;
          }

          if (!event) {
            continue;
          }

          /*
           * Token.
           */
          if (
            event.type ===
            "token"
          ) {
            assistantContent +=
              event.content ?? "";

            setMessages(
              (current) => {
                const updated =
                  [...current];

                updated[
                  updated.length -
                    1
                ] = {
                  ...updated[
                    updated.length -
                      1
                  ],

                  role:
                    "assistant",

                  content:
                    assistantContent,
                };

                return updated;
              },
            );
          }

          /*
           * Sources.
           */
          if (
            event.type ===
            "sources"
          ) {
            setSources(
              event.sources ??
                [],
            );

            /*
             * Also attach them to
             * the current assistant
             * message.
             */
            setMessages(
              (current) => {
                if (
                  current.length ===
                  0
                ) {
                  return current;
                }

                const updated =
                  [...current];

                const last =
                  updated.length -
                  1;

                updated[last] = {
                  ...updated[last],

                  sources:
                    event.sources ??
                    [],
                };

                return updated;
              },
            );
          }

          /*
           * Conversation ID.
           */
          if (
            event.type ===
              "conversation" &&
            event.conversationId
          ) {
            setActiveConversationId(
              event.conversationId,
            );
          }

          /*
           * Persistence error.
           */
          if (
            event.type ===
            "persistence_error"
          ) {
            setError(
              event.error ??
                "The response was generated but could not be saved.",
            );
          }

          /*
           * Fatal error.
           */
          if (
            event.type ===
            "error"
          ) {
            throw new Error(
              event.error ??
                "Agent could not generate a response.",
            );
          }
        }
      }

      /*
       * Process remaining buffer.
       */
      if (buffer.trim()) {
        try {
          const event =
            JSON.parse(
              buffer,
            ) as StreamEvent;

          if (
            event.type ===
            "sources"
          ) {
            setSources(
              event.sources ??
                [],
            );

            setMessages(
              (current) => {
                if (
                  current.length ===
                  0
                ) {
                  return current;
                }

                const updated =
                  [...current];

                updated[
                  updated.length -
                    1
                ] = {
                  ...updated[
                    updated.length -
                      1
                  ],

                  sources:
                    event.sources ??
                    [],
                };

                return updated;
              },
            );
          }

          if (
            event.type ===
              "conversation" &&
            event.conversationId
          ) {
            setActiveConversationId(
              event.conversationId,
            );
          }

          if (
            event.type ===
            "error"
          ) {
            throw new Error(
              event.error ??
                "Agent could not generate a response.",
            );
          }
        } catch {
          /*
           * Ignore incomplete
           * trailing data.
           */
        }
      }

      /*
       * Move conversation to the
       * top of the sidebar.
       */
      setConversations(
        (current) =>
          current
            .map(
              (conversation) =>
                conversation.id ===
                conversationId
                  ? {
                      ...conversation,

                      title:
                        conversation.title ===
                          "New Chat" ||
                        conversation.title ===
                          "New conversation"
                          ? content
                              .replace(
                                /\s+/g,
                                " ",
                              )
                              .slice(
                                0,
                                80,
                              )
                          : conversation.title,

                      updated_at:
                        new Date().toISOString(),
                    }
                  : conversation,
            )
            .sort(
              (a, b) =>
                new Date(
                  b.updated_at,
                ).getTime() -
                new Date(
                  a.updated_at,
                ).getTime(),
            ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Agent could not generate a response.",
      );

      /*
       * Remove empty assistant
       * message if generation failed.
       */
      setMessages(
        (current) =>
          current.filter(
            (message) =>
              !(
                message.role ===
                  "assistant" &&
                !message.content
              ),
          ),
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(
    event: React.FormEvent,
  ) {
    event.preventDefault();

    void sendMessage();
  }

  /*
   * Loading state.
   */
  if (!agent) {
    return (
      <main className="min-h-screen bg-[#f7f7f8] px-5 py-10">
        <div className="mx-auto max-w-4xl">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : (
            <div className="text-sm text-zinc-500">
              Loading agent...
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f7f8] text-[#202024]">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-5 py-6 sm:px-8">

        {/* HEADER */}
        <header className="mb-6 flex items-center justify-between">
          <div>
            <Link
              href={`/agents/${agent.id}`}
              className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900"
            >
              ← Back to Agent
            </Link>

            <div className="mt-4 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-lg">
                🤖
              </div>

              <div>
                <h1 className="font-semibold text-zinc-950">
                  {agent.name}
                </h1>

                <p className="text-xs text-zinc-500">
                  {agent.model_name}
                </p>
              </div>
            </div>
          </div>

          <span className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-medium capitalize text-zinc-600">
            {agent.status}
          </span>
        </header>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* CHAT APPLICATION */}
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                      {/* SIDEBAR DE CONVERSACIONES */}
          <aside className="hidden w-72 shrink-0 border-r border-zinc-100 bg-zinc-50/60 md:flex md:flex-col">
            <div className="border-b border-zinc-100 p-4">
              <button
                type="button"
                onClick={() => void startNewChat()}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="text-base">+</span>
                New Chat
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                Conversations
              </p>

              {loadingHistory &&
              conversations.length === 0 ? (
                <div className="space-y-2 px-2 py-2">
                  <div className="h-10 animate-pulse rounded-xl bg-zinc-200" />
                  <div className="h-10 animate-pulse rounded-xl bg-zinc-200" />
                  <div className="h-10 animate-pulse rounded-xl bg-zinc-200" />
                </div>
              ) : conversations.length === 0 ? (
                <div className="px-2 py-6 text-center">
                  <p className="text-xs leading-5 text-zinc-400">
                    No conversations yet.
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-400">
                    Start a chat with {agent.name}.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {conversations.map((conversation) => {
                    const active =
                      conversation.id ===
                      activeConversationId;

                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          void openConversation(
                            conversation.id,
                          )
                        }
                        className={`w-full rounded-xl px-3 py-3 text-left transition ${
                          active
                            ? "bg-white shadow-sm ring-1 ring-zinc-200"
                            : "hover:bg-white/80"
                        }`}
                      >
                        <p
                          className={`truncate text-sm font-medium ${
                            active
                              ? "text-zinc-900"
                              : "text-zinc-700"
                          }`}
                        >
                          {conversation.title ||
                            "New Chat"}
                        </p>

                        <p className="mt-1 text-[11px] text-zinc-400">
                          {formatConversationDate(
                            conversation.updated_at,
                          )}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          {/* CHAT */}
          <section className="flex min-w-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto p-6">
              {loadingHistory &&
              messages.length === 0 ? (
                <div className="flex min-h-[500px] items-center justify-center">
                  <div className="text-sm text-zinc-400">
                    Loading conversation...
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex min-h-[500px] items-center justify-center">
                  <div className="max-w-lg text-center">
                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-zinc-100 text-2xl">
                      ✨
                    </div>

                    <h2 className="mt-5 text-xl font-semibold text-zinc-900">
                      Talk to {agent.name}
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-zinc-500">
                      Ask this agent about your
                      workspace documents.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-3xl space-y-6">
                  {messages.map(
                    (message, index) => (
                      <div
                        key={
                          message.id ??
                          `${message.role}-${index}`
                        }
                        className={
                          message.role ===
                          "user"
                            ? "flex justify-end"
                            : "flex justify-start"
                        }
                      >
                        <div
                          className={
                            message.role ===
                            "user"
                              ? "max-w-[80%] rounded-2xl bg-zinc-950 px-4 py-3 text-sm leading-6 text-white"
                              : "max-w-[80%] rounded-2xl bg-zinc-100 px-4 py-3 text-sm leading-6 text-zinc-800"
                          }
                        >
                          <div className="whitespace-pre-wrap">
                            {message.content ||
                              (loading &&
                              index ===
                                messages.length -
                                  1
                                ? "..."
                                : "")}
                          </div>

                          {message.sources &&
                            message.sources.length >
                              0 && (
                              <div className="mt-4 border-t border-zinc-200 pt-3">
                                <p className="mb-2 text-xs font-semibold text-zinc-500">
                                  Sources
                                </p>

                                <div className="space-y-1.5">
                                  {message.sources.map(
                                    (source) => (
                                      <a
                                        key={
                                          source.chunkId
                                        }
                                        href={`/api/documents/${source.documentId}/download`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs transition hover:bg-zinc-50"
                                      >
                                        <p className="font-medium text-zinc-700">
                                          📄{" "}
                                          {
                                            source.documentName
                                          }
                                        </p>

                                        {source.location && (
                                          <p className="mt-0.5 text-zinc-400">
                                            {
                                              source.location
                                            }
                                          </p>
                                        )}
                                      </a>
                                    ),
                                  )}
                                </div>
                              </div>
                            )}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            {/* CURRENT SOURCES */}
            {sources.length > 0 && (
              <div className="border-t border-zinc-100 px-6 py-4">
                <div className="mx-auto max-w-3xl">
                  <h3 className="mb-3 text-sm font-semibold text-zinc-900">
                    Sources
                  </h3>

                  <div className="grid gap-2">
                    {sources.map((source) => (
                      <a
                        key={source.chunkId}
                        href={`/api/documents/${source.documentId}/download`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-zinc-200 px-4 py-3 transition hover:bg-zinc-50"
                      >
                        <p className="text-sm font-medium text-zinc-800">
                          📄{" "}
                          {source.documentName}
                        </p>

                        {source.location && (
                          <p className="mt-1 text-xs text-zinc-500">
                            {source.location}
                          </p>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* INPUT */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-zinc-100 p-4"
            >
              <div className="mx-auto flex max-w-3xl gap-3">
                <input
                  value={input}
                  onChange={(event) =>
                    setInput(
                      event.target.value,
                    )
                  }
                  disabled={loading}
                  placeholder={`Ask ${agent.name}...`}
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-4 py-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100 disabled:bg-zinc-50"
                />

                <button
                  type="submit"
                  disabled={
                    loading ||
                    !input.trim()
                  }
                  className="rounded-xl bg-zinc-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading
                    ? "Thinking..."
                    : "Send"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}