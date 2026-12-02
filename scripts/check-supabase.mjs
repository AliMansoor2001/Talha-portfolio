import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.");
  process.exit(1);
}

let supabase;
try {
  supabase = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  await supabase.auth.getSession();
} catch {
  console.error("The Supabase client could not be initialized. Check the URL and publishable key.");
  process.exit(1);
}

try {
  const response = await fetch(new URL("/auth/v1/health", url), {
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
  });
  if (!response.ok) {
    console.error(`Supabase client initialized, but the Auth health check returned HTTP ${response.status}.`);
    process.exit(1);
  }
  console.log("Supabase client initialized; Auth health check succeeded.");
} catch {
  console.error("Supabase client initialized, but the Auth health check could not reach the configured endpoint.");
  process.exit(1);
}
