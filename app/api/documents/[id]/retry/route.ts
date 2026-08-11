import { after, NextResponse } from "next/server";
import {
  createDocumentErrorResponse,
  getDocumentApiContext,
  processDocumentInBackground,
  retryDocumentProcessing,
} from "@/lib/documents/server";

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
    const { row, record } = await retryDocumentProcessing(context, id);

    after(async () => {
      await processDocumentInBackground(context, row.id);
    });

    return NextResponse.json({ document: record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not retry the document.";
    const status = message === "Document not found." ? 404 : 400;

    return createDocumentErrorResponse(message, status);
  }
}