 export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatMessageSource = {
  documentId: string;
  documentName: string;
  chunkId: string;
  similarity: number;

  metadata:
    | Record<string, unknown>
    | null;

  location?: string | null;

  page?: number | null;
  pageStart?: number | null;
  pageEnd?: number | null;

  paragraph?: number | null;
  paragraphStart?: number | null;
  paragraphEnd?: number | null;

  row?: number | null;
  rowStart?: number | null;
  rowEnd?: number | null;
};

export type ChatResponsePayload = {
  response: string;
  message: ChatMessage;
  sources: ChatMessageSource[];
};