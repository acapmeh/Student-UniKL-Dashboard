import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://tsmozdodmnjgyguchyhn.supabase.co';
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRzbW96ZG9kbW5qZ3lndWNoeWhuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0NjQ3OTAsImV4cCI6MjExMTA0MDc5MH0.HhRXrr1WgRHzuEhCuUNdBvnm3ZTnd09f31F_aEfVjSg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/**
 * Creates a non-persisting client for verifying current passwords without
 * downgrading the active session's MFA (aal2) assurance level.
 */
export function createEphemeralSupabaseClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'unikl_verify_pw_ephemeral',
    },
  });
}
