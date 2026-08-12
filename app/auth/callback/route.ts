 import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  const requestedNext =
    requestUrl.searchParams.get("next") || "/";

  const next =
    requestedNext.startsWith("/") &&
    !requestedNext.startsWith("//")
      ? requestedNext
      : "/";

  if (!code) {
    return NextResponse.redirect(
      new URL(
        "/login?error=auth_callback_failed",
        requestUrl.origin,
      ),
    );
  }

  const response = NextResponse.redirect(
    new URL(next, requestUrl.origin),
  );

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          const cookieHeader =
            request.headers.get("cookie");

          if (!cookieHeader) {
            return [];
          }

          return cookieHeader
            .split(";")
            .map((cookie) => {
              const [name, ...value] =
                cookie.trim().split("=");

              return {
                name,
                value: value.join("="),
              };
            });
        },

        setAll(cookiesToSet) {
          cookiesToSet.forEach(
            ({ name, value, options }) => {
              response.cookies.set(
                name,
                value,
                options,
              );
            },
          );
        },
      },
    },
  );

  const { error } =
    await supabase.auth.exchangeCodeForSession(
      code,
    );

  if (error) {
    console.error(
      "Auth callback error:",
      error.message,
    );

    return NextResponse.redirect(
      new URL(
        "/login?error=auth_callback_failed",
        requestUrl.origin,
      ),
    );
  }

  return response;
}