import { eq, like } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

/** Turns a display name into a URL-safe handle, e.g. "Cheshta Dass" → "cheshtadass". */
export function toHandle(name) {
  const base = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20);
  return base.length >= 3 ? base : `reader${base}`;
}

/** Returns a handle that no other user has, adding a number if needed. */
export async function uniqueUsername(name) {
  const base = toHandle(name);
  const taken = new Set(
    (
      await db
        .select({ u: schema.users.username })
        .from(schema.users)
        .where(like(schema.users.username, `${base}%`))
    ).map((r) => r.u),
  );
  if (!taken.has(base)) return base;
  for (let i = 2; i < 10000; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
  return `${base}${Date.now().toString(36)}`;
}

export async function getUserByUsername(username) {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  return u ?? null;
}
