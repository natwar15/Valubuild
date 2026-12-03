/**
 * Public settings for Supabase Auth (sign-in). Both values are meant to be
 * public: the publishable key only lets the browser talk to Supabase Auth.
 * The database tables are locked to the server (RLS on, no client grants), so
 * this key cannot read or write any app data.
 *
 * Project "Valubuild", London (eu-west-2), operated by Smile Oasis Limited.
 * Override with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY (browser) or
 * SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY (server) if the project ever changes.
 */
export const SUPABASE_DEFAULT_URL = 'https://ufvgpivzakkrzvsfeoix.supabase.co';
export const SUPABASE_DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_tYcJCjRyQNQAKDUVPl9kFQ_kdAY2vQk';
