import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

export const isServerSupabaseConfigured =
  Boolean(supabaseUrl) &&
  !supabaseUrl.includes("seu-projeto.supabase.co") &&
  Boolean(serviceRoleKey || anonKey);

/**
 * Cliente exclusivo de servidor (API Routes).
 * Usa SUPABASE_SERVICE_ROLE_KEY quando disponível (ignora RLS com segurança
 * pois toda autorização é validada pela sessão HttpOnly antes da query).
 */
export const supabaseAdmin: SupabaseClient | null = isServerSupabaseConfigured
  ? createClient(supabaseUrl, serviceRoleKey || anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;
