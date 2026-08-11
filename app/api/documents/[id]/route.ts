import { NextResponse } from "next/server";
import {
  createDocumentApiRecord,
  createDocumentErrorResponse,
  deleteDocumentAndObject,
  getDocumentApiContext,
  getDocumentRowById,
} from "@/lib/documents/server";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_: Request, { params }: RouteContext) {
  const context = await getDocumentApiContext();

  if (!context) {
    return createDocumentErrorResponse("Authentication required.", 401);
  }

  const { id } = await params;

  try {
    const document = await getDocumentRowById(context, id);

    if (!document) {
      return createDocumentErrorResponse("Document not found.", 404);
    }

    return NextResponse.json({ document: createDocumentApiRecord(context, document) });
  } catch (error) {
    return createDocumentErrorResponse(
      error instanceof Error ? error.message : "Could not load the document.",
      500,
    );
  }
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const context = await getDocumentApiContext();

  if (!context) {
    return createDocumentErrorResponse("Authentication required.", 401);
  }

  const { id } = await params;

  try {
    const document = await deleteDocumentAndObject(context, id);

    if (!document) {
      return createDocumentErrorResponse("Document not found.", 404);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return createDocumentErrorResponse(
      error instanceof Error ? error.message : "Could not delete the document.",
      500,
    );
  }
}