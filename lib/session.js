import { cache } from 'react';
import { redirect, notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { auth } from '@/auth';
import { db, schema } from '@/lib/db';

/**
 * The signed-in user, or null. Use in server components, server actions and route handlers.
 * Cached for the length of one request, so the header and the page share one lookup.
 * The role, suspension and email confirmation are read fresh from the database every request, so a demoted or
 * suspended account loses its powers immediately (not when its session next refreshes).
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const [row] = await db
    .select({
      role: schema.users.role,
      isBanned: schema.users.isBanned,
      username: schema.users.username,
      emailVerified: schema.users.emailVerified,
    })
    .from(schema.users)
    .where(eq(schema.users.id, id))
    .limit(1);
  if (!row || row.isBanned) return null;
  return {
    ...session.user,
    role: row.role,
    username: row.username,
    isBanned: false,
    // Read fresh too, so confirming the email takes effect straight away.
    emailVerified: Boolean(row.emailVerified),
  };
});

/** Sends visitors to the sign-in page, then back to `returnTo` afterwards. */
export async function requireUser(returnTo = '/') {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  return user;
}

/** Admin-only pages: non-admins get a 404, so the page's existence isn't revealed. */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?callbackUrl=/admin');
  if (user.role !== 'ADMIN') notFound();
  return user;
}

/** Moderator pages (reports): moderators and admins; everyone else gets a 404. */
export async function requireStaff(returnTo = '/admin/reports') {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  if (user.role !== 'ADMIN' && user.role !== 'MODERATOR') notFound();
  return user;
}

export const isStaff = (user) => user?.role === 'ADMIN' || user?.role === 'MODERATOR';
