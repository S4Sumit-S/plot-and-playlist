// Shelves, ratings and reviews.
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { applyStatus, allowedStatuses } from '@/lib/shelf-rules';
import { invalidateCatalog, getCatalog } from './catalog';

const S = schema.shelfItems;
const R = schema.reviews;
const U = schema.users;

// ───────────── Shelves ─────────────

export async function getShelfEntry(userId, titleId) {
  const [row] = await db
    .select()
    .from(S)
    .where(and(eq(S.userId, userId), eq(S.titleId, titleId)));
  return row ?? null;
}

async function titleType(titleId) {
  const [t] = await db
    .select({ type: schema.titles.type })
    .from(schema.titles)
    .where(eq(schema.titles.id, titleId));
  if (!t) throw new Error('Title not found');
  return t.type;
}

/**
 * Puts a title on a shelf (or updates it). `patch` may contain:
 * status, progress, progressOf, favourite, startedAt, finishedAt.
 */
export async function saveShelf(userId, titleId, patch) {
  const type = await titleType(titleId);
  const prev = await getShelfEntry(userId, titleId);

  let next = prev ? { ...prev } : { status: 'FINISHED', favourite: false };
  if (patch.status && patch.status !== prev?.status) {
    if (!allowedStatuses(type).includes(patch.status))
      throw new Error('That shelf isn’t available for this title');
    next = { ...next, ...applyStatus(prev, patch.status, type) };
  } else if (!prev && !patch.status) {
    // e.g. favouriting something not on a shelf yet: assume you've finished it
    next = { ...next, ...applyStatus(null, 'FINISHED', type) };
  }
  for (const k of ['progress', 'progressOf', 'favourite', 'startedAt', 'finishedAt'])
    if (k in patch) next[k] = patch[k];
  // Reaching the last episode / 100% finishes it
  if (next.status === 'IN_PROGRESS') {
    const done = type === 'BOOK' ? next.progress >= 100 : next.progressOf && next.progress >= next.progressOf;
    if (done) next = { ...next, ...applyStatus(next, 'FINISHED', type) };
  }

  const values = {
    status: next.status,
    progress: next.progress ?? null,
    progressOf: next.progressOf ?? null,
    favourite: Boolean(next.favourite),
    startedAt: next.startedAt ?? null,
    finishedAt: next.finishedAt ?? null,
  };
  const [row] = await db
    .insert(S)
    .values({ userId, titleId, ...values })
    .onConflictDoUpdate({ target: [S.userId, S.titleId], set: { ...values, updatedAt: new Date() } })
    .returning();
  return row;
}

export async function removeFromShelf(userId, titleId) {
  await db.delete(S).where(and(eq(S.userId, userId), eq(S.titleId, titleId)));
}

/** Shelf entries joined with catalog data. */
export async function listShelf(userId, { status, type, favourite } = {}) {
  const conds = [eq(S.userId, userId)];
  if (status) conds.push(eq(S.status, status));
  if (favourite) conds.push(eq(S.favourite, true));
  const rows = await db
    .select()
    .from(S)
    .where(and(...conds))
    .orderBy(desc(S.updatedAt));
  const { byId } = await getCatalog();
  return rows
    .map((r) => ({ ...r, title: byId.get(r.titleId) }))
    .filter((r) => r.title && (!type || r.title.type === type));
}

// ───────────── Ratings & reviews ─────────────

// Ratings from suspended accounts don't count.
const notBanned = sql`not exists (select 1 from users bu where bu.id = ${R.userId} and bu.is_banned)`;

/** Recalculates a title's community rating (average of 1–5 stars, and how many). */
export async function recomputeRating(titleId, tx = db) {
  const [agg] = await tx
    .select({ avg: sql`coalesce(avg(${R.rating}), 0)::real`, n: sql`count(*)::int` })
    .from(R)
    .where(and(eq(R.titleId, titleId), notBanned));
  await tx
    .update(schema.titles)
    .set({ ratingAvg: agg.avg, ratingCount: agg.n })
    .where(eq(schema.titles.id, titleId));
}

/** Saves a star rating, and optionally review text. Text left out keeps any existing text. */
export async function saveReview(userId, titleId, { rating, body, spoiler }) {
  await db.transaction(async (tx) => {
    const set = { rating, updatedAt: new Date() };
    if (body !== undefined) set.body = body || null;
    if (spoiler !== undefined) set.spoiler = Boolean(spoiler);
    await tx
      .insert(R)
      .values({ userId, titleId, rating, body: body || null, spoiler: Boolean(spoiler) })
      .onConflictDoUpdate({ target: [R.userId, R.titleId], set });
    await recomputeRating(titleId, tx);
  });
  invalidateCatalog();
}

/** Removes the rating and review together. */
export async function deleteReview(userId, titleId) {
  await db.transaction(async (tx) => {
    await tx.delete(R).where(and(eq(R.userId, userId), eq(R.titleId, titleId)));
    await recomputeRating(titleId, tx);
  });
  invalidateCatalog();
}

export async function getUserReview(userId, titleId) {
  const [row] = await db
    .select()
    .from(R)
    .where(and(eq(R.userId, userId), eq(R.titleId, titleId)));
  return row ?? null;
}

/** Community rating summary and the latest written reviews for a title page. */
export async function titleCommunity(titleId, { limit = 12 } = {}) {
  const [dist, reviews] = await Promise.all([
    db
      .select({ star: sql`ceil(${R.rating})::int`, n: sql`count(*)::int` })
      .from(R)
      .where(and(eq(R.titleId, titleId), notBanned))
      .groupBy(sql`ceil(${R.rating})`),
    db
      .select({
        id: R.id,
        rating: R.rating,
        body: R.body,
        spoiler: R.spoiler,
        createdAt: R.createdAt,
        updatedAt: R.updatedAt,
        userId: U.id,
        name: U.name,
        username: U.username,
        image: U.image,
      })
      .from(R)
      .innerJoin(U, eq(U.id, R.userId))
      // Reviews are public on title pages, private profiles included (only suspended accounts are left out).
      .where(and(eq(R.titleId, titleId), isNotNull(R.body), eq(U.isBanned, false)))
      .orderBy(desc(R.updatedAt))
      .limit(limit),
  ]);
  const counts = [0, 0, 0, 0, 0];
  for (const d of dist) counts[Math.min(5, Math.max(1, d.star)) - 1] += d.n;
  const count = counts.reduce((a, b) => a + b, 0);
  const [t] = await db
    .select({ avg: schema.titles.ratingAvg })
    .from(schema.titles)
    .where(eq(schema.titles.id, titleId));
  return { average: count ? t.avg : null, count, distribution: counts, reviews };
}

/** A user's ratings & reviews, newest first, with catalog data. */
export async function userReviews(userId, { withTextOnly = false } = {}) {
  const rows = await db
    .select()
    .from(R)
    .where(withTextOnly ? and(eq(R.userId, userId), isNotNull(R.body)) : eq(R.userId, userId))
    .orderBy(desc(R.updatedAt));
  const { byId } = await getCatalog();
  return rows.map((r) => ({ ...r, title: byId.get(r.titleId) })).filter((r) => r.title);
}

/** Titles a user has rated (used when deleting an account, to update averages). */
export async function ratedTitleIds(userId) {
  return (await db.select({ id: R.titleId }).from(R).where(eq(R.userId, userId))).map((r) => r.id);
}

export async function recomputeMany(titleIds) {
  if (!titleIds.length) return;
  const ids = [...new Set(titleIds)];
  for (const id of ids) await recomputeRating(id);
  invalidateCatalog();
}
