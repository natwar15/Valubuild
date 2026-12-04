import { Response, NextFunction } from 'express';
import { createPool } from '../db/index.ts';
import type { AuthRequest } from './auth.ts';

/**
 * Daily per-user caps for the routes that cost money (Gemini calls, outgoing
 * email). Use after requireAuth.
 *
 * Counts live in Postgres (public.api_usage, see
 * supabase/migrations/20261204_security_hardening.sql) so the cap holds across
 * every Netlify server instance. If that table isn't there yet, it falls back
 * to an in-memory count, which only holds within one instance.
 */
export const DAILY_LIMITS = {
  ai: 40, // document analysis, Q&A, catchment, broker-doc extraction
  market_scan: 3, // monthly market scan (writes the shared briefing)
  email: 3, // monthly digest emails to yourself
} as const;
export type QuotaBucket = keyof typeof DAILY_LIMITS;

const memory = new Map<string, number>();
let dbAvailable = true;

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function bump(uid: string, bucket: QuotaBucket): Promise<number> {
  if (dbAvailable) {
    try {
      const r = await createPool().query<{ count: number }>(
        `insert into public.api_usage (user_uid, bucket, day, count)
         values ($1, $2, $3::date, 1)
         on conflict (user_uid, bucket, day) do update set count = public.api_usage.count + 1
         returning count`,
        [uid, bucket, today()]
      );
      return r.rows[0].count;
    } catch (err) {
      // 42P01: table missing. Anything else (DB down) also falls back.
      if ((err as { code?: string }).code === '42P01') dbAvailable = false;
      console.warn('api_usage unavailable, using in-memory quota:', (err as Error).message);
    }
  }
  const key = `${today()}:${bucket}:${uid}`;
  if (memory.size > 20000) memory.clear();
  const n = (memory.get(key) || 0) + 1;
  memory.set(key, n);
  return n;
}

export function dailyQuota(bucket: QuotaBucket) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Please sign in to use this feature.' });
    const used = await bump(uid, bucket);
    if (used > DAILY_LIMITS[bucket]) {
      return res
        .status(429)
        .json({ error: "You've reached today's limit for this feature. Please try again tomorrow." });
    }
    next();
  };
}
