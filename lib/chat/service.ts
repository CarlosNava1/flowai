 import type {
  ChatMessage,
  ChatResponsePayload,
  ChatMessageSource,
} from "@/types/chat";

import type {
  SearchSimilarChunksResult,
} from "@/lib/documents/search";

import {
  deepseek,
  DEEPSEEK_MODEL,
} from "@/lib/ai/deepseek";

export type SearchChunksFn = (options: {
  workspaceId: string;
  query: string;
  limit: number;
}) => Promise<SearchSimilarChunksResult[]>;

export type BuildChatReplyInput = {
  messages: ChatMessage[];
  workspaceId: string;
  searchChunks: SearchChunksFn;
  topK?: number;
};

const DEFAULT_TOP_K = 5;

function buildKnowledgeContext(
  chunks: SearchSimilarChunksResult[],
): string {
  if (chunks.length === 0) {
    return "No relevant information was found in the user's documents.";
  }

  return chunks
    .map((chunk, index) => {
      const metadata = chunk.metadata ?? {};

      const page =
        typeof metadata.page_start === "number"
          ? metadata.page_end &&
            metadata.page_end !== metadata.page_start
            ? `Pages ${metadata.page_start}-${metadata.page_end}`
            : `Page ${metadata.page_start}`
          : "";

      return [
        `[SOURCE ${index + 1}]`,
        `Document: ${chunk.documentName}`,
        page ? `Location: ${page}` : "",
        `Content:\n${chunk.content}`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n---\n\n");
}

function buildSystemPrompt(
  hasSources: boolean,
): string {
  return `
You are FlowAI, an AI assistant inside a company knowledge workspace.

Answer the user's question clearly, naturally and directly.

${
  hasSources
    ? `
You have access to retrieved information from the user's documents.

IMPORTANT RULES:

- Use the retrieved document context as the primary source of truth.
- Answer using only information supported by the retrieved context when the question concerns the documents.
- Do not invent facts that are not supported by the context.
- If the retrieved context is insufficient, clearly say that the available documents do not contain enough information.
- You may synthesize information across multiple retrieved sources.
- Do not mention embeddings, vector databases, chunks, retrieval pipelines or internal implementation details.
- Do not reproduce source labels such as [SOURCE 1] in your answer.
`
    : `
No relevant document context was retrieved.

If the user asks about their documents, explain that the available documents do not contain enough relevant information.
`
}

Keep answers concise but useful.
`.trim();
}

function buildSources(
  chunks: SearchSimilarChunksResult[],
): ChatMessageSource[] {
  return chunks.map((chunk) => {
    const metadata = chunk.metadata ?? {};

    const pageStart =
      typeof metadata.page_start === "number"
        ? metadata.page_start
        : null;

    const pageEnd =
      typeof metadata.page_end === "number"
        ? metadata.page_end
        : null;

    let location: string | null = null;

    if (pageStart !== null) {
      location =
        pageEnd !== null &&
        pageEnd !== pageStart
          ? `Pages ${pageStart}-${pageEnd}`
          : `Page ${pageStart}`;
    }

    return {
      documentId: chunk.documentId,
      documentName: chunk.documentName,
      chunkId: chunk.chunkId,
      similarity: chunk.similarity,
      metadata: chunk.metadata,
      location,
      page:
        pageStart !== null
          ? pageStart
          : null,
      pageStart,
      pageEnd,
    };
  });
}

function buildDeepSeekMessages(
  messages: ChatMessage[],
  systemPrompt: string,
  knowledgeContext: string,
) {
  return [
    {
      role: "system" as const,
      content: systemPrompt,
    },

    ...messages.map((message) => ({
      role: message.role,
      content: message.content,
    })),

    {
      role: "user" as const,
      content: `
Relevant knowledge from the workspace:

${knowledgeContext}

Answer the user's latest question using the instructions above.
`.trim(),
    },
  ];
}

/**
 * Retrieves RAG context and starts a streaming DeepSeek response.
 */
export async function buildChatReplyStream(
  input: BuildChatReplyInput,
) {
  const latestUserMessage =
    input.messages.at(-1);

  if (
    !latestUserMessage ||
    latestUserMessage.role !== "user"
  ) {
    throw new Error(
      "The latest message must be from the user.",
    );
  }

  const chunks = await input.searchChunks({
    workspaceId: input.workspaceId,
    query: latestUserMessage.content,
    limit:
      input.topK ?? DEFAULT_TOP_K,
  });

  const knowledgeContext =
    buildKnowledgeContext(chunks);

  const systemPrompt =
    buildSystemPrompt(chunks.length > 0);

  const deepSeekStream =
    await deepseek.chat.completions.create({
      model: DEEPSEEK_MODEL,

      messages: buildDeepSeekMessages(
        input.messages,
        systemPrompt,
        knowledgeContext,
      ),

      temperature: 0.2,

      max_tokens: 1200,

      stream: true,
    });

  return {
    stream: deepSeekStream,
    sources: buildSources(chunks),
  };
}

/**
 * Non-streaming version kept for compatibility.
 */
export async function buildChatReply(
  input: BuildChatReplyInput,
): Promise<ChatResponsePayload> {
  const latestUserMessage =
    input.messages.at(-1);

  if (
    !latestUserMessage ||
    latestUserMessage.role !== "user"
  ) {
    throw new Error(
      "The latest message must be from the user.",
    );
  }

  const chunks = await input.searchChunks({
    workspaceId: input.workspaceId,
    query: latestUserMessage.content,
    limit:
      input.topK ?? DEFAULT_TOP_K,
  });

  const knowledgeContext =
    buildKnowledgeContext(chunks);

  const systemPrompt =
    buildSystemPrompt(chunks.length > 0);

  const completion =
    await deepseek.chat.completions.create({
      model: DEEPSEEK_MODEL,

      messages: buildDeepSeekMessages(
        input.messages,
        systemPrompt,
        knowledgeContext,
      ),

      temperature: 0.2,

      max_tokens: 1200,
    });

  const content =
    completion.choices[0]?.message?.content?.trim();

  if (!content) {
    throw new Error(
      "DeepSeek returned an empty response.",
    );
  }

  return {
    response: content,

    message: {
      role: "assistant",
      content,
    },

    sources: buildSources(chunks),
  };
}