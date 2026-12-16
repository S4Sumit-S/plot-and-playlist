// Email + password accounts: sign-up, log-in checks, password changes and "forgot password" links.
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import {
  hashPassword,
  verifyPassword,
  passwordProblem,
  newToken,
  hashToken,
  normaliseEmail,
  EMAIL_RE,
} from '@/lib/passwords';
import { sendEmail, siteUrl, emailConfigured } from '@/lib/mailer';
import { resetPasswordMessage } from '@/lib/email-templates';
import { sendVerification } from './email-verification';
import { usernameProblem } from '@/lib/shelf-rules';
import { hit, peek, clear, minutes } from './rate-limit';
import { uniqueUsername } from './users';

const U = schema.users;
/**
 * The email that becomes an admin when it signs up, on your own computer only. On the live site the
 * first admin is made from the terminal instead (npm run user:role -- you@example.com admin), so
 * nobody can claim admin just by signing up with an address.
 */
export const adminEmailFor = () =>
  process.env.NODE_ENV === 'production' ? null : process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;

// Limits (attempts per window). Generous for people, slow for scripts guessing passwords.
// On your own computer every visitor shares one address, so the per-address limits are looser there.
const dev = process.env.NODE_ENV !== 'production';
export const LIMITS = {
  loginPerEmail: [8, 15 * 60], // 8 wrong passwords per account per 15 minutes
  loginPerIp: [dev ? 1000 : 40, 15 * 60],
  signupPerIp: [dev ? 500 : 10, 60 * 60],
  resetPerEmail: [dev ? 20 : 3, 60 * 60],
  resetPerIp: [dev ? 500 : 10, 60 * 60],
};

export const signupInput = z.object({
  name: z.string().trim().min(1, 'Please enter your name.').max(60, 'Use at most 60 characters.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .refine((v) => EMAIL_RE.test(v), 'Please enter a valid email address.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => v || undefined)
    .superRefine((v, ctx) => {
      const problem = v && usernameProblem(v);
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
  password: z.string().max(1000),
});

/** Creates an account. Returns { user } or { errors: { field: message } }. */
export async function createAccount(input, { ip = 'unknown' } = {}) {
  const parsed = signupInput.safeParse(input);
  if (!parsed.success)
    return { errors: Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])) };
  const { name, email, username, password } = parsed.data;
  const weak = passwordProblem(password, { email, name, username });
  if (weak) return { errors: { password: weak } };

  const limit = await hit(`signup:ip:${ip}`, ...LIMITS.signupPerIp);
  if (!limit.ok)
    return {
      errors: {
        form: `Too many sign-ups from this network. Try again in ${minutes(limit.retryAfterSec)} minutes.`,
      },
    };

  const [existing] = await db.select({ id: U.id, hash: U.passwordHash }).from(U).where(eq(U.email, email));
  if (existing)
    return {
      errors: {
        email: existing.hash
          ? 'An account with this email already exists. Log in instead.'
          : 'This email already has an account without a password. Use “Forgot password” to set one.',
      },
    };
  if (username) {
    const [taken] = await db.select({ id: U.id }).from(U).where(eq(U.username, username));
    if (taken) return { errors: { username: 'That username is taken. Please pick another.' } };
  }

  const [user] = await db
    .insert(U)
    .values({
      name,
      email,
      username: username || (await uniqueUsername(name)),
      passwordHash: await hashPassword(password),
      role: email === adminEmailFor() ? 'ADMIN' : 'USER',
    })
    .returning();
  // "Confirm your email" link. A sending problem never blocks sign-up: they can ask again from the site.
  try {
    await sendVerification(user.id);
  } catch (e) {
    console.error('✖ Confirmation email failed:', e?.message || e);
  }
  return { user };
}

/**
 * Checks an email and password. Returns { user } or { error: 'invalid' | 'locked' | 'banned', retryAfterSec }.
 * The same 'invalid' answer is given for an unknown email and a wrong password.
 */
export async function authenticate(rawEmail, password, { ip = 'unknown' } = {}) {
  const email = normaliseEmail(rawEmail);
  const emailKey = `login:email:${email}`;
  const ipLimit = await hit(`login:ip:${ip}`, ...LIMITS.loginPerIp);
  if (!ipLimit.ok) return { error: 'locked', retryAfterSec: ipLimit.retryAfterSec };
  const locked = await peek(emailKey, LIMITS.loginPerEmail[0]);
  if (!locked.ok) return { error: 'locked', retryAfterSec: locked.retryAfterSec };

  const [user] = EMAIL_RE.test(email) ? await db.select().from(U).where(eq(U.email, email)) : [];
  // Very long "passwords" are refused before hashing (no real password is anywhere near this long).
  const ok = String(password ?? '').length <= 1024 && (await verifyPassword(password, user?.passwordHash));
  if (!ok) {
    await hit(emailKey, ...LIMITS.loginPerEmail);
    return { error: 'invalid' };
  }
  if (user.isBanned) return { error: 'banned' };
  await clear(emailKey);
  return { user };
}

/** True if this is the account's current password (used before deleting an account). */
export async function checkPassword(userId, password) {
  if (typeof password !== 'string' || !password || password.length > 1024) return false;
  const [u] = await db
    .select({ h: U.passwordHash })
    .from(U)
    .where(eq(U.id, String(userId)));
  return verifyPassword(password, u?.h);
}

export async function hasPassword(userId) {
  const [u] = await db.select({ h: U.passwordHash }).from(U).where(eq(U.id, userId));
  return Boolean(u?.h);
}

async function storePassword(userId, password) {
  const [u] = await db
    .update(U)
    .set({ passwordHash: await hashPassword(password), sessionVersion: sql`${U.sessionVersion} + 1` })
    .where(eq(U.id, userId))
    .returning({ sessionVersion: U.sessionVersion });
  return u.sessionVersion;
}

/**
 * Changes (or, for accounts without one, sets) a password. Signs out other devices.
 * Returns { sessionVersion } or { errors }.
 */
export async function changePassword(userId, { current, next }) {
  const [u] = await db.select().from(U).where(eq(U.id, userId));
  if (!u) return { errors: { form: 'Account not found.' } };
  if (u.passwordHash) {
    const key = `change:user:${userId}`;
    const limit = await peek(key, 8);
    if (!limit.ok)
      return { errors: { current: `Too many tries. Wait ${minutes(limit.retryAfterSec)} minutes.` } };
    if (!(await verifyPassword(current, u.passwordHash))) {
      await hit(key, 8, 15 * 60);
      return { errors: { current: 'That isn’t your current password.' } };
    }
    if (current === next) return { errors: { next: 'Pick a password different from your current one.' } };
  }
  const weak = passwordProblem(next, u);
  if (weak) return { errors: { next: weak } };
  return { sessionVersion: await storePassword(userId, next) };
}

/**
 * Sends a "reset your password" link if the email has an account. Always looks the same from outside.
 * Returns { devLink } when no email service is set up and we're not in production, so you can test locally.
 */
export async function requestPasswordReset(rawEmail, { ip = 'unknown' } = {}) {
  const email = normaliseEmail(rawEmail);
  if (!EMAIL_RE.test(email)) return { error: 'Please enter a valid email address.' };
  const ipLimit = await hit(`reset:ip:${ip}`, ...LIMITS.resetPerIp);
  const emailLimit = await hit(`reset:email:${email}`, ...LIMITS.resetPerEmail);
  if (!ipLimit.ok || !emailLimit.ok)
    return {
      error: `Too many reset requests. Try again in ${minutes(Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec))} minutes.`,
    };

  const [user] = await db.select().from(U).where(eq(U.email, email));
  if (!user || user.isBanned) return {};
  const { token, hash } = newToken();
  await db.insert(schema.passwordResets).values({
    userId: user.id,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  const link = `${siteUrl()}/reset-password?token=${token}`;
  await sendEmail({ to: email, ...resetPasswordMessage({ name: user.name, link }) });
  const showLink = !emailConfigured() && process.env.NODE_ENV !== 'production';
  return showLink ? { devLink: link } : {};
}

/** The account a reset link belongs to, or null if it's unknown, used or expired. */
export async function findResetToken(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const [row] = await db
    .select({
      id: schema.passwordResets.id,
      userId: schema.passwordResets.userId,
      email: U.email,
      name: U.name,
      username: U.username,
    })
    .from(schema.passwordResets)
    .innerJoin(U, eq(U.id, schema.passwordResets.userId))
    .where(
      and(
        eq(schema.passwordResets.tokenHash, hashToken(token)),
        isNull(schema.passwordResets.usedAt),
        gt(schema.passwordResets.expiresAt, new Date()),
        eq(U.isBanned, false),
      ),
    );
  return row ?? null;
}

/** Sets a new password from a reset link. Returns { email } or { errors }. */
export async function resetPassword(token, password) {
  const row = await findResetToken(token);
  if (!row)
    return { errors: { form: 'This reset link has expired or was already used. Ask for a new one.' } };
  const weak = passwordProblem(password, row);
  if (weak) return { errors: { password: weak } };
  // Claim this link first (atomically), so the same link can't be used twice at the same moment.
  const [claimed] = await db
    .update(schema.passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.passwordResets.id, row.id), isNull(schema.passwordResets.usedAt)))
    .returning({ id: schema.passwordResets.id });
  if (!claimed)
    return { errors: { form: 'This reset link has expired or was already used. Ask for a new one.' } };
  await storePassword(row.userId, password);
  // Use up any other open links, and since the link reached their inbox, the email counts as confirmed.
  await db
    .update(schema.passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.passwordResets.userId, row.userId), isNull(schema.passwordResets.usedAt)));
  await db
    .update(U)
    .set({ emailVerified: new Date() })
    .where(and(eq(U.id, row.userId), eq(U.email, row.email), isNull(U.emailVerified)));
  await clear(`login:email:${row.email}`);
  return { email: row.email };
}

/** Proof that the server (not a browser) asked to accept a new session version. */
export function sessionVersionProof(userId, version) {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET is not set');
  return createHmac('sha256', secret || 'dev-secret')
    .update(`sv:${userId}:${version}`)
    .digest('base64url');
}

/** Sets a password from the command line (db/set-password.js). */
export async function setPasswordByEmail(email, password) {
  const [u] = await db
    .select()
    .from(U)
    .where(eq(U.email, normaliseEmail(email)));
  if (!u) return { error: 'No account has that email address.' };
  const weak = passwordProblem(password, u);
  if (weak) return { error: weak };
  await storePassword(u.id, password);
  await clear(`login:email:${u.email}`);
  return { user: u };
}
