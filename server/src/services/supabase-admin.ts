import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";

/** Server-only Supabase client. Never import this module from client code. */
export const supabaseAdmin = env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;
