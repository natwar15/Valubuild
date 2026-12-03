import { createClient } from '@supabase/supabase-js';
import { SUPABASE_DEFAULT_PUBLISHABLE_KEY, SUPABASE_DEFAULT_URL } from './shared/supabaseConfig';

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || SUPABASE_DEFAULT_URL;
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || SUPABASE_DEFAULT_PUBLISHABLE_KEY;

/**
 * Browser client, used for sign-in only. All app data goes through our own
 * API (/api/...), which checks the access token on every request.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // Implicit flow so email confirmation and reset links work even when opened
    // on a different device or browser from the one that asked for them.
    flowType: 'implicit',
  },
});

/** The current access token, or '' when signed out. */
export async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? '';
}

/** Which social sign-ins are switched on in Supabase (so we only show working buttons). */
export async function enabledProviders(): Promise<{ google: boolean }> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    const body = await r.json();
    return { google: Boolean(body?.external?.google) };
  } catch {
    return { google: false };
  }
}

export interface CapturePayload {
  email: string;
  source: string;
  tier?: string;
}

/** Founding-owner sign-up: stored server-side in the London database. */
export async function submitLead(payload: CapturePayload): Promise<{ success: boolean }> {
  const r = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.error || 'Unable to register right now.');
  return { success: true };
}
