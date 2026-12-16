// Shelves, ratings, privacy and account deletion against a real database. Skipped without DATABASE_URL.
import 'dotenv/config';
import { describe, it, expect, afterAll, beforeAll } from 'vitest';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('library & profiles in the database', async () => {
  const { db, pool, schema } = hasDb ? await import('@/lib/db') : {};
  const lib = hasDb ? await import('@/services/library') : {};
  const prof = hasDb ? await import('@/services/profiles') : {};
  const { eq, inArray } = await import('drizzle-orm');

  const stamp = Date.now().toString(36);
  const users = [];
  let book, movie, series;

  async function makeUser(n) {
    const [u] = await db
      .insert(schema.users)
      .values({ email: `it-${stamp}-${n}@example.com`, name: `IT ${n}`, username: `it_${stamp}_${n}` })
      .returning();
    users.push(u.id);
    return u;
  }
  const titleRow = async (id) => (await db.select().from(schema.titles).where(eq(schema.titles.id, id)))[0];

  beforeAll(async () => {
    const pick = async (type) =>
      (
        await db
          .select()
          .from(schema.titles)
          .where(eq(schema.titles.type, type))
          .orderBy(schema.titles.slug)
          .limit(40)
      ).at(-1);
    [book, movie, series] = await Promise.all([pick('BOOK'), pick('MOVIE'), pick('SERIES')]);
  });

  afterAll(async () => {
    if (users.length) {
      const ids = [book.id, movie.id, series.id];
      await db.delete(schema.users).where(inArray(schema.users.id, users));
      await lib.recomputeMany(ids);
    }
    await pool?.end();
  });

  it('moves a book through the shelves with dates and progress', async () => {
    const u = await makeUser('shelf');
    let e = await lib.saveShelf(u.id, book.id, { status: 'IN_PROGRESS', progress: 40 });
    expect(e).toMatchObject({ status: 'IN_PROGRESS', progress: 40 });
    expect(e.startedAt).toBeInstanceOf(Date);
    e = await lib.saveShelf(u.id, book.id, { progress: 100 });
    expect(e.status).toBe('FINISHED'); // reaching 100% finishes it
    expect(e.finishedAt).toBeInstanceOf(Date);
    expect(await prof.booksFinishedThisYear(u.id)).toBe(1);
    e = await lib.saveShelf(u.id, series.id, { status: 'IN_PROGRESS', progress: 7, progressOf: 8 });
    e = await lib.saveShelf(u.id, series.id, { progress: 8 });
    expect(e.status).toBe('FINISHED');
    await expect(lib.saveShelf(u.id, movie.id, { status: 'IN_PROGRESS' })).rejects.toThrow();
    e = await lib.saveShelf(u.id, movie.id, { favourite: true }); // favouriting unshelved = watched
    expect(e).toMatchObject({ status: 'FINISHED', favourite: true });
    expect(await prof.profileStats(u.id)).toMatchObject({ books: 1, movies: 1, series: 1 });
    await lib.removeFromShelf(u.id, movie.id);
    expect(await lib.getShelfEntry(u.id, movie.id)).toBeNull();
  });

  it('keeps the title average and count in step with ratings, suspensions and deletions', async () => {
    const before = await titleRow(book.id);
    const a = await makeUser('ra');
    const b = await makeUser('rb');
    await lib.saveReview(a.id, book.id, { rating: 5 });
    await lib.saveReview(b.id, book.id, { rating: 2, body: 'Not for me.', spoiler: false });
    let t = await titleRow(book.id);
    expect(t.ratingCount).toBe(before.ratingCount + 2);

    const community = await lib.titleCommunity(book.id);
    expect(community.reviews.some((r) => r.username === b.username)).toBe(true);

    await prof.setBanned(b.id, true);
    t = await titleRow(book.id);
    expect(t.ratingCount).toBe(before.ratingCount + 1);
    expect((await lib.titleCommunity(book.id)).reviews.some((r) => r.username === b.username)).toBe(false);
    await prof.setBanned(b.id, false);
    expect((await titleRow(book.id)).ratingCount).toBe(before.ratingCount + 2);

    await lib.saveReview(a.id, book.id, { rating: 3 }); // changing a rating doesn't add a new one
    expect((await titleRow(book.id)).ratingCount).toBe(before.ratingCount + 2);
    expect((await lib.getUserReview(a.id, book.id)).rating).toBe(3);

    await prof.deleteAccount(a.id);
    await prof.deleteAccount(b.id);
    t = await titleRow(book.id);
    expect(t.ratingCount).toBe(before.ratingCount);
    expect(t.ratingAvg).toBeCloseTo(before.ratingAvg, 4);
  });

  it('hides a private library from others but not from its owner or staff', async () => {
    const u = await makeUser('priv');
    const other = await makeUser('other');
    expect(prof.visibility(u, other).canSeeLibrary).toBe(true);
    const priv = { ...u, isPrivate: true };
    expect(prof.visibility(priv, other).canSeeLibrary).toBe(false);
    expect(prof.visibility(priv, null).canSeeLibrary).toBe(false);
    expect(prof.visibility(priv, u)).toEqual({ isOwner: true, canSeeLibrary: true });
    expect(prof.visibility(priv, { id: 'x', role: 'MODERATOR' }).canSeeLibrary).toBe(true);
  });

  it('shows a private profile’s written reviews on title pages too', async () => {
    const u = await makeUser('privrev');
    await lib.saveReview(u.id, series.id, { rating: 4, body: 'Private thoughts.' });
    await db.update(schema.users).set({ isPrivate: true }).where(eq(schema.users.id, u.id));
    const c = await lib.titleCommunity(series.id);
    expect(c.reviews.some((r) => r.username === u.username)).toBe(true);
  });

  it('rejects a username someone else already has', async () => {
    const a = await makeUser('ua');
    const b = await makeUser('ub');
    const clash = await prof.updateProfile(b.id, {
      name: 'B',
      username: a.username,
      bio: null,
      location: null,
      isPrivate: false,
    });
    expect(clash.username).toMatch(/taken/);
  });

  it('stores reading goals per year', async () => {
    const u = await makeUser('goal');
    await prof.setGoal(u.id, 12, 2026);
    await prof.setGoal(u.id, 20, 2026);
    expect((await prof.getGoal(u.id, 2026)).target).toBe(20);
    await prof.setGoal(u.id, 0, 2026);
    expect(await prof.getGoal(u.id, 2026)).toBeNull();
  });
});
