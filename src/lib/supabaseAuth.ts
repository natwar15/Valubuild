import { SUPABASE_DEFAULT_PUBLISHABLE_KEY, SUPABASE_DEFAULT_URL } from '../shared/supabaseConfig.ts';

/** The signed-in user, as the API routes see it. */
export interface VerifiedUser {
  uid: string;
  email?: string;
  name?: string;
  email_verified: boolean;
}

const URL_ = (process.env.SUPABASE_URL || SUPABASE_DEFAULT_URL).replace(/\/$/, '');
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || SUPABASE_DEFAULT_PUBLISHABLE_KEY;

// Access tokens live for an hour; remember a checked token briefly so a page
// that makes several API calls doesn't ask Supabase each time.
const cache = new Map<string, { user: VerifiedUser; until: number }>();
const CACHE_MS = 60_000;

/**
 * Checks a Supabase access token with Supabase Auth (London) and returns the
 * user. Asking the Auth server, rather than only checking the signature,
 * also catches tokens of users who signed out everywhere or were deleted.
 */
export async function verifyAccessToken(token: string): Promise<VerifiedUser> {
  const now = Date.now();
  const hit = cache.get(token);
  if (hit && hit.until > now) return hit.user;

  const r = await fetch(`${URL_}/auth/v1/user`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`token rejected (${r.status})`);
  const u = (await r.json()) as {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    user_metadata?: { full_name?: string; name?: string };
  };
  if (!u?.id) throw new Error('token rejected');

  const user: VerifiedUser = {
    uid: u.id,
    email: u.email || undefined,
    name: u.user_metadata?.full_name || u.user_metadata?.name || undefined,
    email_verified: Boolean(u.email_confirmed_at),
  };
  if (cache.size > 2000) for (const [k, v] of cache) if (v.until < now) cache.delete(k);
  cache.set(token, { user, until: now + CACHE_MS });
  return user;
}

/** Forget cached tokens for a user (after account deletion). */
export function forgetUser(uid: string) {
  for (const [k, v] of cache) if (v.user.uid === uid) cache.delete(k);
}
