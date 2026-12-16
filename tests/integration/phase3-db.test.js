// Accounts, playlists and recommendations against a real database. Skipped without DATABASE_URL.
import 'dotenv/config';
import { describe, it, expect, afterAll, beforeAll } from 'vitest';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('phase 3 in the database', async () => {
  const { db, pool, schema } = hasDb ? await import('@/lib/db') : {};
  const acc = hasDb ? await import('@/services/accounts') : {};
  const pl = hasDb ? await import('@/services/playlists') : {};
  const rec = hasDb ? await import('@/services/recommend') : {};
  const quiz = hasDb ? await import('@/services/quiz') : {};
  const lib = hasDb ? await import('@/services/library') : {};
  const { eq, inArray, like } = await import('drizzle-orm');

  const stamp = Date.now().toString(36);
  const ip = `test-${stamp}`;
  const users = [];
  let titles;

  async function account(n, extra = {}) {
    const r = await acc.createAccount(
      {
        name: `IT ${n}`,
        email: `it3-${stamp}-${n}@example.com`,
        password: 'Correct horse battery 9',
        ...extra,
      },
      { ip },
    );
    if (r.user) {
      users.push(r.user.id);
      // These tests are about playlists and accounts, so treat the email as confirmed.
      await db.update(schema.users).set({ emailVerified: new Date() }).where(eq(schema.users.id, r.user.id));
      r.user.emailVerified = new Date();
    }
    return r;
  }

  beforeAll(async () => {
    titles = await db.select().from(schema.titles).orderBy(schema.titles.slug).limit(12);
  });

  afterAll(async () => {
    if (users.length) await db.delete(schema.users).where(inArray(schema.users.id, users));
    await db.delete(schema.authAttempts).where(like(schema.authAttempts.key, `%${stamp}%`));
    await pool?.end();
  });

  it('creates accounts with hashed passwords and refuses duplicates', async () => {
    const { user } = await account('a');
    expect(user.passwordHash).toMatch(/^scrypt\$/);
    expect(user.email).toBe(`it3-${stamp}-a@example.com`);
    expect(user.username).toMatch(/^it/);
    const dup = await account('a', { email: `IT3-${stamp}-A@Example.com` });
    expect(dup.errors.email).toMatch(/already exists/);
    const weak = await account('b', { password: 'password1' });
    expect(weak.errors.password).toMatch(/common/);
    const taken = await account('c', { username: user.username });
    expect(taken.errors.username).toMatch(/taken/);
  });

  it('authenticates, and locks an email after too many wrong passwords', async () => {
    const { user } = await account('lock');
    expect((await acc.authenticate(user.email, 'Correct horse battery 9', { ip })).user.id).toBe(user.id);
    expect((await acc.authenticate(user.email, 'nope', { ip })).error).toBe('invalid');
    expect((await acc.authenticate(`missing-${stamp}@example.com`, 'nope', { ip })).error).toBe('invalid');
    for (let i = 0; i < 8; i++) await acc.authenticate(user.email, 'wrong', { ip: `${ip}-${i}` });
    const locked = await acc.authenticate(user.email, 'Correct horse battery 9', { ip });
    expect(locked.error).toBe('locked');
    expect(locked.retryAfterSec).toBeGreaterThan(0);
  });

  it('resets a password with a one-time link and bumps the session version', async () => {
    const { user } = await account('reset');
    const { devLink } = await acc.requestPasswordReset(user.email, { ip });
    const token = new URL(devLink).searchParams.get('token');
    expect((await acc.findResetToken(token)).userId).toBe(user.id);
    const res = await acc.resetPassword(token, 'Brand new secret 42');
    expect(res.email).toBe(user.email);
    expect(await acc.findResetToken(token)).toBeNull();
    expect((await acc.resetPassword(token, 'Another one 77')).errors.form).toMatch(/expired/);
    const [row] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(row.sessionVersion).toBe(1);
    expect((await acc.authenticate(user.email, 'Brand new secret 42', { ip })).user).toBeTruthy();
    // Unknown emails get the same (empty) answer
    expect(await acc.requestPasswordReset(`nobody-${stamp}@example.com`, { ip: `${ip}-x` })).toEqual({});
  });

  it('changes a password only with the current one', async () => {
    const { user } = await account('change');
    expect(
      (await acc.changePassword(user.id, { current: 'nope', next: 'Something new 12' })).errors.current,
    ).toBeTruthy();
    const ok = await acc.changePassword(user.id, {
      current: 'Correct horse battery 9',
      next: 'Something new 12',
    });
    expect(ok.sessionVersion).toBe(1);
    expect(acc.sessionVersionProof(user.id, 1)).not.toBe(acc.sessionVersionProof(user.id, 2));
  });

  it('builds, orders and protects playlists', async () => {
    const { user: owner } = await account('owner');
    const { user: other } = await account('other');
    const { playlist } = await pl.createPlaylist(owner, {
      name: 'Night Reads',
      isPublic: true,
      theme: 'night',
    });
    expect(playlist.art).toBe('moon');
    for (const t of titles.slice(0, 3)) expect((await pl.addTitle(playlist.id, owner, t.id)).ok).toBe(true);
    expect((await pl.addTitle(playlist.id, owner, titles[0].id)).already).toBe(true);
    expect((await pl.addTitle(playlist.id, other, titles[5].id)).error).toBeTruthy();

    await pl.moveTitle(playlist.id, owner, titles[2].id, 'top');
    await pl.setNote(playlist.id, owner, titles[2].id, '  Read first  ');
    let view = await pl.getPlaylist(playlist.id, other);
    expect(view.items.map((i) => i.titleId)).toEqual([titles[2].id, titles[0].id, titles[1].id]);
    expect(view.items[0].note).toBe('Read first');
    expect(view.items.map((i) => i.position)).toEqual([0, 1, 2]);
    expect(view.canEdit).toBe(false);

    expect((await pl.toggleLike(playlist.id, other, true)).likes).toBe(1);
    expect((await pl.toggleLike(playlist.id, owner, true)).error).toMatch(/own/);
    expect((await pl.listPlaylists({ scope: 'liked', likedBy: other.id })).map((p) => p.id)).toContain(
      playlist.id,
    );

    await pl.updatePlaylist(playlist.id, owner, { name: 'Night Reads', isPublic: false });
    expect(await pl.getPlaylist(playlist.id, other)).toBeNull();
    expect(await pl.getPlaylist(playlist.id, null)).toBeNull();
    expect((await pl.getPlaylist(playlist.id, owner)).isOwner).toBe(true);
    expect(await pl.getPlaylist(playlist.id, { id: 'staff', role: 'MODERATOR' })).toBeTruthy();
    expect((await pl.listPlaylists({ scope: 'liked', likedBy: other.id })).map((p) => p.id)).not.toContain(
      playlist.id,
    );

    const menu = await pl.playlistsForTitle(owner.id, titles[0].id);
    expect(menu.find((m) => m.id === playlist.id)).toMatchObject({ has: true, count: 3 });

    expect(await pl.deletePlaylist(playlist.id, other)).toBe(false);
    expect(await pl.deletePlaylist(playlist.id, owner)).toBe(true);
    const left = await db
      .select()
      .from(schema.playlistItems)
      .where(eq(schema.playlistItems.playlistId, playlist.id));
    expect(left).toHaveLength(0);
  });

  it('has the 21 featured starter playlists', async () => {
    const featured = await pl.listPlaylists({ scope: 'featured', limit: 100 });
    expect(featured.filter((p) => p.seedKey?.startsWith('starter:')).length).toBe(21);
    expect(featured[0].name).toBe('Feel-Good Rom-Coms');
    expect(featured[0].count).toBeGreaterThan(5);
  });

  it('recommends from quiz answers and shelves, never repeating what you have', async () => {
    const { user } = await account('rec');
    const empty = await rec.recommendFor(user.id);
    expect(empty.taste.signals).toBe(0);

    await quiz.saveQuiz(user.id, { genres: ['horror'], mood: ['spooked'], format: ['Book'] });
    expect((await quiz.getQuiz(user.id)).vibe.name).toBe('The Midnight Ghost Hunter');
    const { picks } = await rec.recommendFor(user.id, { limit: 10 });
    expect(picks).toHaveLength(10);
    expect(picks.filter((p) => p.title.genres.includes('horror')).length).toBeGreaterThanOrEqual(6);

    const first = picks[0].title.id;
    await lib.saveShelf(user.id, first, { status: 'WANT' });
    const after = await rec.recommendFor(user.id, { limit: 50 });
    expect(after.picks.map((p) => p.title.id)).not.toContain(first);

    const books = await rec.scoreTitles(after.taste, { type: 'Book', limit: 5 });
    expect(books.every((p) => p.title.type === 'Book')).toBe(true);
  });
});
