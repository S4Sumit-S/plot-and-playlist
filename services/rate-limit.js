// Simple fixed-window limits stored in the database, so they hold across restarts and servers.
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';

/**
 * Counts one attempt for `key`. Returns { ok, remaining, retryAfterSec }.
 * ok is false once more than `limit` attempts happened inside `windowSec`.
 */
export async function hit(key, limit, windowSec) {
  const { rows } = await db.execute(sql`
    insert into auth_attempts (key, count, reset_at)
    values (${key}, 1, now() + make_interval(secs => ${windowSec}))
    on conflict (key) do update set
      count = case when auth_attempts.reset_at < now() then 1 else auth_attempts.count + 1 end,
      reset_at = case when auth_attempts.reset_at < now() then now() + make_interval(secs => ${windowSec})
                      else auth_attempts.reset_at end
    returning count, extract(epoch from (reset_at - now()))::int as wait`);
  const { count, wait } = rows[0];
  // Every so often, clear out expired counters so the table doesn't grow forever.
  if (Math.random() < 0.01) prune().catch(() => {});
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfterSec: Math.max(1, wait) };
}

/** Reads without counting. */
export async function peek(key, limit) {
  const { rows } = await db.execute(
    sql`select count, extract(epoch from (reset_at - now()))::int as wait from auth_attempts where key = ${key} and reset_at > now()`,
  );
  if (!rows.length) return { ok: true, retryAfterSec: 0 };
  return { ok: rows[0].count < limit, retryAfterSec: Math.max(1, rows[0].wait) };
}

export async function clear(key) {
  await db.execute(sql`delete from auth_attempts where key = ${key}`);
}

/** Old rows are useless; tidy them now and then. */
export async function prune() {
  await db.execute(sql`delete from auth_attempts where reset_at < now() - interval '1 day'`);
}

export const minutes = (sec) => Math.max(1, Math.ceil(sec / 60));
