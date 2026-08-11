 import { NextResponse } from "next/server";

import {
  createDocumentErrorResponse,
  createSignedDocumentUrl,
  getDocumentApiContext,
} from "@/lib/documents/server";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(
  _: Request,
  { params }: RouteContext,
) {
  const context =
    await getDocumentApiContext();

  if (!context) {
    return createDocumentErrorResponse(
      "Authentication required.",
      401,
    );
  }

  const { id } = await params;

  try {
    const signedUrl =
      await createSignedDocumentUrl(
        context,
        id,
      );

    return NextResponse.redirect(
      signedUrl,
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not create the download URL.";

    const status =
      message ===
      "Document not found."
        ? 404
        : 500;

    return createDocumentErrorResponse(
      message,
      status,
    );
  }
}