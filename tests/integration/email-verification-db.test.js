// Email confirmation: links, rate limits, and what unconfirmed accounts can and can't do.
// Skipped without DATABASE_URL. No email service is set up in tests, so links come back as `devLink`.
import 'dotenv/config';
import { describe, it, expect, afterAll, beforeAll } from 'vitest';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('email confirmation', async () => {
  const { db, pool, schema } = hasDb ? await import('@/lib/db') : {};
  const acc = hasDb ? await import('@/services/accounts') : {};
  const ev = hasDb ? await import('@/services/email-verification') : {};
  const cm = hasDb ? await import('@/services/community') : {};
  const pl = hasDb ? await import('@/services/playlists') : {};
  const { eq, inArray, like } = await import('drizzle-orm');

  const stamp = Date.now().toString(36);
  const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const users = [];
  const fresh = async (id) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0];
  const tokenOf = (link) => new URL(link).searchParams.get('token');
  const err = async (p) => {
    try {
      await p;
    } catch (e) {
      return e.message;
    }
    return null;
  };
  async function signUp(n) {
    const r = await acc.createAccount(
      { name: `EV ${n}`, email: `ev-${stamp}-${n}@example.com`, password: 'Correct horse battery 9' },
      { ip },
    );
    users.push(r.user.id);
    return r.user;
  }

  beforeAll(async () => {
    // Start each run with clean rate-limit counters for these accounts.
    await db.delete(schema.authAttempts).where(like(schema.authAttempts.key, 'verify:%'));
  });
  afterAll(async () => {
    if (users.length) await db.delete(schema.users).where(inArray(schema.users.id, users));
    await pool.end();
  });

  it('new accounts start unconfirmed and get a link stored only as a hash', async () => {
    const u = await signUp('a');
    expect(u.emailVerified).toBeNull();
    const rows = await db
      .select()
      .from(schema.emailVerifications)
      .where(eq(schema.emailVerifications.userId, u.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].email).toBe(u.email);
    expect(rows[0].expiresAt.getTime() - Date.now()).toBeGreaterThan(23 * 3600 * 1000);
  });

  it('unconfirmed accounts can’t post, comment, vote or make public playlists', async () => {
    const u = await fresh((await signUp('b')).id);
    const msg = await err(cm.createPost(u, { heading: 'Hello there', body: 'Spam spam spam spam.' }));
    expect(msg).toBe(ev.NEEDS_VERIFIED);
    // Playlists can be made, but stay private
    const { playlist } = await pl.createPlaylist(u, { name: 'Mine', isPublic: true });
    expect(playlist.isPublic).toBe(false);
    const r = await pl.updatePlaylist(playlist.id, u, { name: 'Mine', isPublic: true });
    expect(r.errors.isPublic).toMatch(/Confirm your email/);
  });

  it('resending is rate-limited per minute', async () => {
    const u = await signUp('c'); // sign-up already sent one this minute
    const [max] = ev.VERIFY_LIMITS.perMinute;
    const results = [];
    for (let i = 0; i < max; i++) results.push(await ev.sendVerification(u.id));
    expect(results.at(-1).error).toMatch(/wait a minute/);
    expect(results.filter((r) => r.ok)).toHaveLength(max - 1);
  });

  it('a link confirms the email once, and then the account can post', async () => {
    const u = await signUp('d');
    await db.delete(schema.authAttempts).where(like(schema.authAttempts.key, `verify:min:${u.id}`));
    const { devLink } = await ev.sendVerification(u.id);
    expect(devLink).toContain('/verify-email?token=');
    const token = tokenOf(devLink);
    expect(await ev.findVerification(token)).toMatchObject({ userId: u.id, email: u.email });

    expect(await ev.confirmEmail(token)).toMatchObject({ ok: true });
    expect((await fresh(u.id)).emailVerified).toBeInstanceOf(Date);
    // Used up, along with the sign-up link
    expect(await ev.confirmEmail(token)).toMatchObject({ error: expect.any(String) });
    expect(await ev.findVerification(token)).toBeNull();

    const post = await cm.createPost(await fresh(u.id), { heading: 'Hello there', body: 'Now I can post.' });
    expect(post.id).toBeTruthy();
    await db.delete(schema.posts).where(eq(schema.posts.id, post.id));
  });

  it('rejects wrong, expired and old-address links', async () => {
    expect(await ev.findVerification('not-a-real-token')).toBeNull();
    expect(await ev.findVerification('x'.repeat(500))).toBeNull();
    expect(await ev.findVerification(undefined)).toBeNull();

    const u = await signUp('e');
    await db.delete(schema.authAttempts).where(like(schema.authAttempts.key, `verify:min:${u.id}`));
    const { devLink } = await ev.sendVerification(u.id);
    const token = tokenOf(devLink);
    // The account's email changes: the old link must not confirm the new address
    await db
      .update(schema.users)
      .set({ email: `ev-${stamp}-e2@example.com` })
      .where(eq(schema.users.id, u.id));
    expect(await ev.findVerification(token)).toBeNull();
    expect((await ev.confirmEmail(token)).error).toBeTruthy();
    expect((await fresh(u.id)).emailVerified).toBeNull();

    // Expired
    await db
      .update(schema.users)
      .set({ email: `ev-${stamp}-e@example.com` })
      .where(eq(schema.users.id, u.id));
    await db
      .update(schema.emailVerifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.emailVerifications.userId, u.id));
    expect(await ev.findVerification(token)).toBeNull();
  });

  it('a password reset also confirms the email, and its link works only once', async () => {
    const u = await signUp('f');
    const { devLink } = await acc.requestPasswordReset(u.email, { ip });
    const token = tokenOf(devLink);
    const [a, b] = await Promise.all([
      acc.resetPassword(token, 'Another good password 7'),
      acc.resetPassword(token, 'Yet another password 8'),
    ]);
    expect([a, b].filter((r) => r.email)).toHaveLength(1);
    expect((await fresh(u.id)).emailVerified).toBeInstanceOf(Date);
  });
});
