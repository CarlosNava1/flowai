 import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  console.log("SUPABASE CLIENT CONFIG", {
    url,
    hasPublishableKey:
      Boolean(publishableKey),
    publishableKeyLength:
      publishableKey?.length ?? 0,
  });

  return createBrowserClient(
    url!,
    publishableKey!,
  );
}