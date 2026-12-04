-- Security hardening (December 2026). Apply in the Supabase SQL editor or via MCP.

-- Per-user daily counters for AI and email endpoints (server-only; see
-- src/middleware/userQuota.ts).
create table if not exists public.api_usage (
  user_uid text not null,
  bucket text not null,
  day date not null default (now() at time zone 'utc')::date,
  count integer not null default 0,
  primary key (user_uid, bucket, day)
);
alter table public.api_usage enable row level security;

-- The app talks to Postgres directly as the postgres role; nothing uses the
-- Supabase Data API. Take table access away from the public API roles so data
-- stays private even if RLS were ever switched off on a table.
-- (Undo: grant select, insert, update, delete on all tables in schema public to anon, authenticated;)
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
