# Security model

## Who can reach the data

- **The browser never talks to the database.** It only uses Supabase Auth
  (sign-in) with the public publishable key. Every read and write of app data
  goes through our API (`server.ts`, `src/server/*`), which connects to Postgres
  as the `postgres` role.
- **The Supabase Data API is shut off for app tables.** RLS is on with no
  policies, and the `anon` and `authenticated` roles have no grants on any
  `public` table (`supabase/migrations/20261204_security_hardening.sql`). Do not
  add grants or RLS policies to "make persistence work" from the browser: add an
  API route instead.

## Whose data a request may touch

- The user id is **never taken from the request body or URL**. `requireAuth`
  (`src/middleware/auth.ts`) sends the bearer token to Supabase Auth
  (`GET /auth/v1/user`) and sets `req.user.uid` from Supabase's answer. This is
  the same identity `auth.uid()` would give inside Postgres.
- Every query on per-user tables filters on that server-verified uid
  (`and(eq(table.id, id), eq(table.userUid, uid))`), so passing someone else's
  report or submission id returns 404. Keep this pattern for every new route.

## Abuse limits

- Paid features (Gemini, outgoing email) have per-user daily caps
  (`src/middleware/userQuota.ts`, counted in `public.api_usage`).
- Public endpoints have per-IP limits (`src/server/marketRoutes.ts`,
  `src/server/leadEmail.ts`).

## Browser protections

- Security headers and the Content Security Policy live in `netlify.toml`
  (pages) and `src/middleware/securityHeaders.ts` (API). A new third-party
  script, font, image or API host must be added to the CSP there.
- The Google Maps key is public by design. It is restricted in Google Cloud to
  our site's address (HTTP referrer) and to the Maps JavaScript API only.
