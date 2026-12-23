import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://jxewpvovzzknanpfllwv.supabase.co";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_Bs5uWcInIt-BjSzdptPzxg_r1SLuKBq";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;

export function getSupabase() {
  browserClient ??= createBrowserClient(url, publishableKey);
  return browserClient;
}
