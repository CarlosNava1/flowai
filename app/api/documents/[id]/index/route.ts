import { NextResponse } from "next/server";
import { createDocumentErrorResponse, getDocumentApiContext } from "@/lib/documents/server";
import { indexDocument } from "@/lib/documents/indexing";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: RouteContext) {
  const context = await getDocumentApiContext();

  if (!context) {
    return createDocumentErrorResponse("Authentication required.", 401);
  }

  const { id } = await params;

  try {
    const result = await indexDocument(context, id);
    return NextResponse.json({ result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not index the document.";
    const status = message === "Document not found." ? 404 : 400;

    return createDocumentErrorResponse(message, status);
  }
}
