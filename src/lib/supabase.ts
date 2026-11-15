import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { env, isSupabaseConfigured, supabaseConfig, supabaseConfigIssues } from './env'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured || !supabaseConfig) {
    throw new Error(
      `Supabase is not configured. ${supabaseConfigIssues.join(' ') || 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env'}`,
    )
  }

  client ??= createClient(supabaseConfig.url, supabaseConfig.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
    global: {
      headers: { 'x-application-name': 'bote-bayad-dashboard' },
    },
  })

  return client
}

export const supabaseReady = env.isSupabaseConfigured
