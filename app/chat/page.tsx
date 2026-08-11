 "use client";

import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { FlowAiIcon } from "@/components/flowai-icon";

import type {
  ChatMessage,
  ChatMessageSource,
} from "@/types/chat";

type DisplayMessage = ChatMessage & {
  id: string;
  sources?: ChatMessageSource[];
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

type ConversationsResponse = {
  conversations?: Conversation[];
  error?: string;
};

type ConversationResponse = {
  conversation?: Conversation;
  messages?: ConversationMessage[];
  error?: string;
};

type StreamEvent = {
  type?: string;
  content?: string;
  sources?: unknown;
  error?: string;
  conversationId?: string;
};

const suggestions = [
  "Summarize a document",
  "Analyze a report",
  "Draft an email",
  "Find information",
];

function isChatSource(
  value: unknown,
): value is ChatMessageSource {
  if (
    typeof value !== "object" ||
    value === null
  ) {
    return false;
  }

  return (
    "documentId" in value &&
    typeof value.documentId === "string" &&
    "documentName" in value &&
    typeof value.documentName === "string" &&
    "chunkId" in value &&
    typeof value.chunkId === "string" &&
    "similarity" in value &&
    typeof value.similarity === "number"
  );
}

function getSourceDetail(
  source: ChatMessageSource,
): string {
  if (
    typeof source.location === "string" &&
    source.location.trim()
  ) {
    return source.location;
  }

  const metadata = source.metadata;

  if (!metadata) {
    return "Chunk";
  }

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

  if (pageStart !== null) {
    if (
      pageEnd !== null &&
      pageEnd !== pageStart
    ) {
      return `Pages ${pageStart}-${pageEnd}`;
    }

    return `Page ${pageStart}`;
  }

  const chunkIndex =
    typeof metadata.chunk_index ===
    "number"
      ? metadata.chunk_index
      : null;

  if (chunkIndex !== null) {
    return `Chunk ${chunkIndex + 1}`;
  }

  return "Chunk";
}

/*
 * Creates the URL used by Sources.
 *
 * Example:
 *
 * /api/documents/123/download#page=7
 */
function getSourceUrl(
  source: ChatMessageSource,
): string {
  const metadata =
    source.metadata;

  const pageStart =
    typeof metadata?.page_start ===
    "number"
      ? metadata.page_start
      : null;

  const baseUrl =
    `/api/documents/${encodeURIComponent(
      source.documentId,
    )}/download`;

  if (pageStart !== null) {
    return `${baseUrl}#page=${pageStart}`;
  }

  return baseUrl;
}

function extractStoredSources(
  metadata: Record<
    string,
    unknown
  > | null,
): ChatMessageSource[] {
  if (!metadata) {
    return [];
  }

  const sources =
    metadata.sources;

  if (!Array.isArray(sources)) {
    return [];
  }

  return sources.filter(
    isChatSource,
  );
}

function formatConversationDate(
  date: string,
): string {
  const value =
    new Date(date);

  const now =
    new Date();

  const isToday =
    value.toDateString() ===
    now.toDateString();

  if (isToday) {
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

export default function ChatPage() {
  const [
    messages,
    setMessages,
  ] = useState<
    DisplayMessage[]
  >([]);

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
    input,
    setInput,
  ] = useState("");

  const [
    isLoading,
    setIsLoading,
  ] = useState(false);

  const [
    isLoadingHistory,
    setIsLoadingHistory,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState<
    string | null
  >(null);

  const endOfConversationRef =
    useRef<HTMLDivElement>(
      null,
    );

  /*
   * Load conversations when
   * the page opens.
   */
  useEffect(() => {
    void loadConversations();
  }, []);

  /*
   * Scroll to latest message.
   */
  useEffect(() => {
    endOfConversationRef.current?.scrollIntoView(
      {
        behavior: "smooth",
        block: "end",
      },
    );
  }, [
    messages,
    isLoading,
  ]);

  async function loadConversations() {
    try {
      setIsLoadingHistory(
        true,
      );

      setError(null);

      const response =
        await fetch(
          "/api/conversations",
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
            "Could not load conversations.",
        );
      }

      setConversations(
        (
          payload.conversations ??
          []
        ).sort(
          (a, b) =>
            new Date(
              b.updated_at,
            ).getTime() -
            new Date(
              a.updated_at,
            ).getTime(),
        ),
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof
          Error
          ? caughtError.message
          : "Could not load conversation history.",
      );
    } finally {
      setIsLoadingHistory(
        false,
      );
    }
  }

  async function createConversation(
    title = "New Chat",
  ): Promise<Conversation> {
    const response =
      await fetch(
        "/api/conversations",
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

    return conversation;
  }

  async function openConversation(
    conversationId: string,
  ) {
    if (isLoading) {
      return;
    }

    try {
      setError(null);

      setIsLoadingHistory(
        true,
      );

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

      const loadedMessages:
        DisplayMessage[] =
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
                ? extractStoredSources(
                    message.metadata,
                  )
                : undefined,
          }),
        );

      setMessages(
        loadedMessages,
      );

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
    } catch (caughtError) {
      setError(
        caughtError instanceof
          Error
          ? caughtError.message
          : "Could not load conversation.",
      );
    } finally {
      setIsLoadingHistory(
        false,
      );
    }
  }

  async function startNewChat() {
    if (isLoading) {
      return;
    }

    try {
      setError(null);

      await createConversation();
    } catch (caughtError) {
      setError(
        caughtError instanceof
          Error
          ? caughtError.message
          : "Could not create conversation.",
      );
    }
  }

  async function sendMessage(
    message: string,
  ) {
    const content =
      message.trim();

    if (
      !content ||
      isLoading
    ) {
      return;
    }

    try {
      setError(null);

      let conversationId =
        activeConversationId;

      /*
       * Create conversation
       * automatically on first message.
       */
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

      const userMessage:
        DisplayMessage = {
        id:
          crypto.randomUUID(),
        role: "user",
        content,
      };

      const nextMessages =
        [
          ...messages,
          userMessage,
        ];

      setMessages(
        nextMessages,
      );

      setInput("");

      setIsLoading(true);

      const conversationMessages:
        ChatMessage[] =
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
        );

      const response =
        await fetch(
          "/api/chat",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify(
              {
                conversationId,
                messages:
                  conversationMessages,
              },
            ),
          },
        );

      if (!response.ok) {
        let errorMessage =
          "Unable to reach FlowAI. Please try again.";

        try {
          const payload =
            (await response.json()) as {
              error?: string;
            };

          if (
            typeof payload.error ===
            "string"
          ) {
            errorMessage =
              payload.error;
          }
        } catch {
          // Ignore JSON parsing errors.
        }

        throw new Error(
          errorMessage,
        );
      }

      if (!response.body) {
        throw new Error(
          "FlowAI returned an empty response.",
        );
      }

      const assistantId =
        crypto.randomUUID();

      setMessages(
        (current) => [
          ...current,
          {
            id: assistantId,
            role: "assistant",
            content: "",
          },
        ],
      );

      const reader =
        response.body.getReader();

      const decoder =
        new TextDecoder();

      let buffer = "";

      let assistantContent =
        "";

      try {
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
            buffer.split(
              "\n",
            );

          buffer =
            lines.pop() ??
            "";

          for (
            const line of lines
          ) {
            const trimmed =
              line.trim();

            if (!trimmed) {
              continue;
            }

            let event:
              StreamEvent;

            try {
              event =
                JSON.parse(
                  trimmed,
                ) as StreamEvent;
            } catch {
              continue;
            }

            /*
             * Streaming token.
             */
            if (
              event.type ===
                "token" &&
              typeof event.content ===
                "string"
            ) {
              assistantContent +=
                event.content;

              setMessages(
                (current) =>
                  current.map(
                    (item) =>
                      item.id ===
                      assistantId
                        ? {
                            ...item,
                            content:
                              assistantContent,
                          }
                        : item,
                  ),
              );
            }

            /*
             * Sources.
             */
            if (
              event.type ===
                "sources" &&
              Array.isArray(
                event.sources,
              )
            ) {
              const sources =
                event.sources.filter(
                  isChatSource,
                );

              setMessages(
                (current) =>
                  current.map(
                    (item) =>
                      item.id ===
                      assistantId
                        ? {
                            ...item,
                            sources,
                          }
                        : item,
                  ),
              );
            }

            /*
             * Conversation ID.
             */
            if (
              event.type ===
                "conversation" &&
              typeof event.conversationId ===
                "string"
            ) {
              setActiveConversationId(
                event.conversationId,
              );
            }

            /*
             * Fatal API error.
             */
            if (
              event.type ===
              "error"
            ) {
              throw new Error(
                event.error ??
                  "FlowAI could not generate a response.",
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
                  "The response could not be saved to history.",
              );
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      /*
       * Move current chat
       * to the top.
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
    } catch (caughtError) {
      /*
       * Remove empty assistant
       * message if generation failed.
       */
      setMessages(
        (current) =>
          current.filter(
            (item) =>
              !(
                item.role ===
                  "assistant" &&
                item.content === ""
              ),
          ),
      );

      setError(
        caughtError instanceof
          Error
          ? caughtError.message
          : "Unable to reach FlowAI. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    void sendMessage(input);
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent
        .isComposing
    ) {
      event.preventDefault();

      void sendMessage(input);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#202024] lg:h-screen lg:overflow-hidden">

      <AppSidebar />

      <main className="lg:ml-64 lg:h-screen">
        <div className="flex min-h-[calc(100vh-112px)] flex-col lg:h-screen lg:min-h-0">

          {/* HEADER */}

          <header className="flex shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-5 py-5 sm:px-8 lg:px-10">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-950">
                AI Assistant
              </h1>

              <p className="mt-1 text-sm text-zinc-500">
                Ask FlowAI anything about your work.
              </p>
            </div>

            <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Online
            </span>
          </header>

          {/* CHAT WORKSPACE */}

          <div className="flex min-h-0 flex-1">

            {/* CONVERSATION SIDEBAR */}

            <aside className="hidden w-72 shrink-0 flex-col border-r border-zinc-200 bg-white lg:flex">

              <div className="border-b border-zinc-100 p-4">
                <button
                  type="button"
                  onClick={
                    startNewChat
                  }
                  disabled={
                    isLoading
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#242429] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FlowAiIcon
                    name="sparkles"
                    className="h-4 w-4"
                  />

                  New Chat
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3">

                <div className="px-2 pb-2 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Chats
                  </p>
                </div>

                {isLoadingHistory ? (
                  <div className="space-y-2 px-1">
                    <div className="h-12 animate-pulse rounded-xl bg-zinc-100" />
                    <div className="h-12 animate-pulse rounded-xl bg-zinc-100" />
                    <div className="h-12 animate-pulse rounded-xl bg-zinc-100" />
                  </div>
                ) : conversations.length ===
                  0 ? (
                  <div className="px-3 py-8 text-center">

                    <div className="mx-auto grid h-9 w-9 place-items-center rounded-xl bg-zinc-100 text-zinc-400">
                      <FlowAiIcon
                        name="chat"
                        className="h-4 w-4"
                      />
                    </div>

                    <p className="mt-3 text-xs font-medium text-zinc-600">
                      No conversations yet
                    </p>

                    <p className="mt-1 text-xs leading-5 text-zinc-400">
                      Start a new chat to see it here.
                    </p>

                  </div>
                ) : (
                  <div className="space-y-1">

                    {conversations.map(
                      (
                        conversation,
                      ) => {
                        const isActive =
                          conversation.id ===
                          activeConversationId;

                        return (
                          <button
                            key={
                              conversation.id
                            }
                            type="button"
                            onClick={() =>
                              void openConversation(
                                conversation.id,
                              )
                            }
                            disabled={
                              isLoading
                            }
                            className={`group w-full rounded-xl px-3 py-3 text-left transition ${
                              isActive
                                ? "bg-violet-50 text-violet-700"
                                : "text-zinc-700 hover:bg-zinc-50"
                            } disabled:cursor-not-allowed disabled:opacity-60`}
                          >
                            <div className="flex items-start gap-3">

                              <span
                                className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                                  isActive
                                    ? "bg-violet-100 text-violet-600"
                                    : "bg-zinc-100 text-zinc-500 group-hover:bg-white"
                                }`}
                              >
                                <FlowAiIcon
                                  name="chat"
                                  className="h-4 w-4"
                                />
                              </span>

                              <span className="min-w-0 flex-1">

                                <span
                                  className={`block truncate text-sm font-medium ${
                                    isActive
                                      ? "text-violet-700"
                                      : "text-zinc-700"
                                  }`}
                                >
                                  {conversation.title ||
                                    "New Chat"}
                                </span>

                                <span
                                  className={`mt-1 block text-[11px] ${
                                    isActive
                                      ? "text-violet-400"
                                      : "text-zinc-400"
                                  }`}
                                >
                                  {formatConversationDate(
                                    conversation.updated_at,
                                  )}
                                </span>

                              </span>
                            </div>
                          </button>
                        );
                      },
                    )}

                  </div>
                )}
              </div>
            </aside>

            {/* CHAT */}

            <section
              aria-live="polite"
              className="min-h-0 min-w-0 flex-1 overflow-y-auto"
            >
              <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-5 py-8 sm:px-8">

                {/* MOBILE NEW CHAT */}

                <div className="mb-5 lg:hidden">
                  <button
                    type="button"
                    onClick={
                      startNewChat
                    }
                    disabled={
                      isLoading
                    }
                    className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 shadow-sm transition hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    <FlowAiIcon
                      name="sparkles"
                      className="h-4 w-4"
                    />

                    New Chat
                  </button>
                </div>

                {isLoadingHistory ? (
                  <div className="m-auto text-sm text-zinc-400">
                    Loading conversation...
                  </div>
                ) : messages.length ===
                  0 ? (
                  <div className="m-auto w-full max-w-xl text-center">

                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#242429] text-white shadow-sm">
                      <FlowAiIcon
                        name="sparkles"
                        className="h-6 w-6"
                      />
                    </span>

                    <h2 className="mt-6 text-2xl font-semibold tracking-tight text-zinc-950">
                      How can I help you today?
                    </h2>

                    <p className="mt-2 text-sm text-zinc-500">
                      Start a conversation or choose a suggestion below.
                    </p>

                    <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
                      {suggestions.map(
                        (
                          suggestion,
                        ) => (
                          <button
                            key={
                              suggestion
                            }
                            type="button"
                            onClick={() =>
                              setInput(
                                suggestion,
                              )
                            }
                            className="group flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3.5 text-sm font-medium text-zinc-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
                          >
                            <span>
                              {
                                suggestion
                              }
                            </span>

                            <FlowAiIcon
                              name="arrow"
                              className="h-4 w-4 text-zinc-400 transition group-hover:text-violet-500"
                            />
                          </button>
                        ),
                      )}
                    </div>

                  </div>
                ) : (
                  <div className="space-y-6">

                    {messages.map(
                      (message) => (
                        <article
                          key={
                            message.id
                          }
                          className={`flex ${
                            message.role ===
                            "user"
                              ? "justify-end"
                              : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm sm:max-w-[75%] ${
                              message.role ===
                              "user"
                                ? "rounded-br-md bg-[#242429] text-white"
                                : "rounded-bl-md border border-zinc-200 bg-white text-zinc-700"
                            }`}
                          >

                            {message.role ===
                            "assistant" ? (
                              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-violet-600">

                                <FlowAiIcon
                                  name="sparkles"
                                  className="h-3.5 w-3.5"
                                />

                                FlowAI
                              </div>
                            ) : null}

                            <p className="whitespace-pre-wrap">
                              {
                                message.content
                              }
                            </p>

                            {/* SOURCES */}

                            {message.role ===
                              "assistant" &&
                            message.sources &&
                            message.sources.length >
                              0 ? (
                              <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">

                                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                                  Sources
                                </p>

                                <ul className="mt-2 space-y-1">

                                  {message.sources.map(
                                    (
                                      source,
                                    ) => {
                                      const sourceUrl =
                                        getSourceUrl(
                                          source,
                                        );

                                      return (
                                        <li
                                          key={
                                            source.chunkId
                                          }
                                        >
                                          <a
                                            href={
                                              sourceUrl
                                            }
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group flex items-center justify-between rounded-lg px-2 py-2 transition hover:bg-white"
                                          >

                                            <span className="min-w-0">

                                              <span className="flex items-center gap-2">

                                                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white text-zinc-500 shadow-sm">

                                                  <FlowAiIcon
                                                    name="document"
                                                    className="h-3.5 w-3.5"
                                                  />

                                                </span>

                                                <span className="min-w-0">

                                                  <span className="block truncate text-xs font-medium text-zinc-700 group-hover:text-violet-600">
                                                    {
                                                      source.documentName
                                                    }
                                                  </span>

                                                  <span className="mt-0.5 block text-[11px] text-zinc-400">
                                                    {getSourceDetail(
                                                      source,
                                                    )}
                                                  </span>

                                                </span>

                                              </span>

                                            </span>

                                            <FlowAiIcon
                                              name="arrow"
                                              className="ml-3 h-3.5 w-3.5 shrink-0 text-zinc-300 transition group-hover:translate-x-0.5 group-hover:text-violet-500"
                                            />

                                          </a>
                                        </li>
                                      );
                                    },
                                  )}

                                </ul>
                              </div>
                            ) : null}

                          </div>
                        </article>
                      ),
                    )}

                  </div>
                )}

                {isLoading ? (
                  <article className="mt-6 flex justify-start">

                    <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-500 shadow-sm">

                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />

                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400 [animation-delay:120ms]" />

                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400 [animation-delay:240ms]" />

                      Thinking...
                    </div>

                  </article>
                ) : null}

                {error ? (
                  <p
                    role="alert"
                    className="mt-6 rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
                  >
                    {error}
                  </p>
                ) : null}

                <div
                  ref={
                    endOfConversationRef
                  }
                />

              </div>
            </section>
          </div>

          {/* INPUT */}

          <div className="shrink-0 border-t border-zinc-200 bg-white px-5 py-4 sm:px-8 lg:px-10">

            <form
              onSubmit={
                handleSubmit
              }
              className="mx-auto max-w-3xl"
            >

              <div className="flex items-end gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-2 shadow-sm transition focus-within:border-violet-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-violet-100">

                <textarea
                  value={input}
                  onChange={(
                    event,
                  ) =>
                    setInput(
                      event.target
                        .value,
                    )
                  }
                  onKeyDown={
                    handleKeyDown
                  }
                  placeholder="Ask FlowAI anything..."
                  rows={1}
                  disabled={
                    isLoading
                  }
                  className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 disabled:cursor-not-allowed"
                />

                <button
                  type="submit"
                  disabled={
                    !input.trim() ||
                    isLoading
                  }
                  aria-label="Send message"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
                >
                  <FlowAiIcon
                    name="arrow"
                    className="h-4 w-4 -rotate-45"
                  />
                </button>

              </div>

              <p className="mt-2 text-center text-xs text-zinc-400">
                FlowAI can make mistakes. Check important information.
              </p>

            </form>
          </div>

        </div>
      </main>
    </div>
  );
}