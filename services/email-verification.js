// "Confirm your email": links sent at sign-up (and on request), and what confirming does.
//
// Safety:
// - Each link has a long random code. Only its SHA-256 hash is stored, so a database leak can't confirm anyone.
// - A link works once, for 24 hours, and only for the address it was sent to.
// - Sending is rate-limited per account, so nobody can use the site to flood an inbox or use up the
//   email service's daily allowance.
// - Links use the site's fixed address (never one taken from the visitor's request).
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { newToken, hashToken } from '@/lib/passwords';
import { sendEmail, siteUrl, emailConfigured } from '@/lib/mailer';
import { verifyEmailMessage } from '@/lib/email-templates';
import { hit, minutes } from './rate-limit';

const U = schema.users;
const EV = schema.emailVerifications;
const DAY_MS = 24 * 60 * 60 * 1000;
const dev = process.env.NODE_ENV !== 'production';

export const VERIFY_LIMITS = {
  perMinute: [dev ? 10 : 1, 60], // one email a minute per account (looser on your own computer)
  perDay: [dev ? 50 : 5, 24 * 60 * 60], // five a day per account
};

/** The message shown when an unconfirmed account tries something that needs a confirmed email. */
export const NEEDS_VERIFIED =
  'Please confirm your email address first. Check your inbox, or use “Resend email” at the top of the page.';

export const isVerified = (user) => Boolean(user?.emailVerified);

/**
 * Sends a confirmation link to the account's current email. Returns { ok, devLink? } or { error }.
 * `devLink` is only given on your own computer when no email service is set up, so you can test.
 */
export async function sendVerification(userId) {
  const [user] = await db
    .select({ id: U.id, email: U.email, name: U.name, emailVerified: U.emailVerified, isBanned: U.isBanned })
    .from(U)
    .where(eq(U.id, String(userId)))
    .limit(1);
  if (!user || user.isBanned) return { error: 'Account not found.' };
  if (user.emailVerified) return { ok: true, already: true };

  const perMinute = await hit(`verify:min:${user.id}`, ...VERIFY_LIMITS.perMinute);
  if (!perMinute.ok) return { error: 'We just sent one. Please wait a minute before asking again.' };
  const perDay = await hit(`verify:day:${user.id}`, ...VERIFY_LIMITS.perDay);
  if (!perDay.ok)
    return {
      error: `You’ve asked for a lot of emails today. Try again in ${minutes(perDay.retryAfterSec)} minutes, and check your spam folder.`,
    };

  const { token, hash } = newToken();
  await db.insert(EV).values({
    userId: user.id,
    email: user.email,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + DAY_MS),
  });
  const link = `${siteUrl()}/verify-email?token=${token}`;
  const sent = await sendEmail({ to: user.email, ...verifyEmailMessage({ name: user.name, link }) });
  const showLink = !emailConfigured() && dev;
  if (!sent.sent && !showLink)
    return { error: 'We couldn’t send the email just now. Please try again in a few minutes.' };
  return showLink ? { ok: true, devLink: link } : { ok: true };
}

/** The link's details if it can still be used: { id, userId, email, verified }, otherwise null. */
export async function findVerification(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const [row] = await db
    .select({ id: EV.id, userId: EV.userId, email: EV.email, current: U.email, verified: U.emailVerified })
    .from(EV)
    .innerJoin(U, eq(U.id, EV.userId))
    .where(
      and(
        eq(EV.tokenHash, hashToken(token)),
        isNull(EV.usedAt),
        gt(EV.expiresAt, new Date()),
        eq(U.isBanned, false),
      ),
    )
    .limit(1);
  // A link for an old address doesn't confirm a new one.
  if (!row || row.email !== row.current) return null;
  return { id: row.id, userId: row.userId, email: row.email, verified: Boolean(row.verified) };
}

/** Confirms the email a link was sent to. Returns { ok, email } or { error }. Each link works once. */
export async function confirmEmail(token) {
  const row = await findVerification(token);
  if (!row) return { error: 'This link has expired or was already used.' };
  return db.transaction(async (tx) => {
    // Claim the link atomically, so the same link can't be used twice at the same moment.
    const [claimed] = await tx
      .update(EV)
      .set({ usedAt: new Date() })
      .where(and(eq(EV.id, row.id), isNull(EV.usedAt)))
      .returning({ id: EV.id });
    if (!claimed) return { error: 'This link has expired or was already used.' };
    await tx
      .update(U)
      .set({ emailVerified: new Date() })
      .where(and(eq(U.id, row.userId), eq(U.email, row.email), isNull(U.emailVerified)));
    // Any other open links for this account are no longer needed.
    await tx
      .update(EV)
      .set({ usedAt: new Date() })
      .where(and(eq(EV.userId, row.userId), isNull(EV.usedAt)));
    return { ok: true, email: row.email };
  });
}

/** For actions: throws-free check that returns the standard message for unconfirmed accounts. */
export const verificationProblem = (user) => (isVerified(user) ? null : NEEDS_VERIFIED);
