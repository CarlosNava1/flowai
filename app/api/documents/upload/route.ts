import { after, NextResponse } from "next/server";
import {
  createDocumentErrorResponse,
  createQueuedDocument,
  getDocumentApiContext,
  processDocumentInBackground,
  uploadDocumentObject,
} from "@/lib/documents/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = await getDocumentApiContext();

  if (!context) {
    return createDocumentErrorResponse("Authentication required.", 401);
  }

  const formData = await request.formData();
  const fileEntry = formData.get("file");

  if (!(fileEntry instanceof File)) {
    return createDocumentErrorResponse("A file is required.", 400);
  }

  try {
    const { row, record } = await createQueuedDocument(context, fileEntry);
    await uploadDocumentObject(context, row, fileEntry);

    after(async () => {
      await processDocumentInBackground(context, row.id);
    });

    return NextResponse.json({ document: record }, { status: 201 });
  } catch (error) {
    return createDocumentErrorResponse(
      error instanceof Error ? error.message : "Could not upload the document.",
      500,
    );
  }
}