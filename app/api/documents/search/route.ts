import { NextResponse } from "next/server";
import { createDocumentErrorResponse, getDocumentApiContext } from "@/lib/documents/server";
import { searchSimilarChunks } from "@/lib/documents/search";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = await getDocumentApiContext();

  if (!context) {
    return createDocumentErrorResponse("Authentication required.", 401);
  }

  const payload = (await request.json().catch(() => null)) as { query?: unknown; limit?: unknown } | null;
  const query = typeof payload?.query === "string" ? payload.query : "";
  const limit = typeof payload?.limit === "number" ? payload.limit : undefined;

  try {
    const results = await searchSimilarChunks({
      // Always the server-resolved workspace for the authenticated session;
      // the client never supplies workspaceId directly.
      workspaceId: context.workspace.id,
      query,
      limit,
    });

    return NextResponse.json({ results });
  } catch (error) {
    return createDocumentErrorResponse(
      error instanceof Error ? error.message : "Could not search documents.",
      400,
    );
  }
}
