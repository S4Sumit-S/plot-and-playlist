// Profiles: public pages, stats, activity, settings, photos, reading goals and account deletion.
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { usernameProblem } from '@/lib/shelf-rules';
import { listShelf, userReviews, ratedTitleIds, recomputeMany } from './library';
import { getCatalog } from './catalog';

const U = schema.users;
const S = schema.shelfItems;

export async function getUserByUsername(username) {
  const [u] = await db
    .select()
    .from(U)
    .where(eq(U.username, String(username).toLowerCase()));
  if (!u) return null;
  // Never needed for showing a profile; keep it out of anything that renders.
  const { passwordHash, ...rest } = u;
  return { ...rest, hasPassword: Boolean(passwordHash) };
}

/** What a viewer may see on someone's profile. */
export function visibility(user, viewer) {
  const isOwner = viewer?.id === user.id;
  const isStaff = viewer?.role === 'ADMIN' || viewer?.role === 'MODERATOR';
  return { isOwner, canSeeLibrary: isOwner || isStaff || !user.isPrivate };
}

// ───────────── Stats & overview ─────────────

export async function profileStats(userId) {
  const [rows, playlists, reviews] = await Promise.all([
    db
      .select({ type: schema.titles.type, n: sql`count(*)::int` })
      .from(S)
      .innerJoin(schema.titles, eq(schema.titles.id, S.titleId))
      .where(and(eq(S.userId, userId), eq(S.status, 'FINISHED')))
      .groupBy(schema.titles.type),
    db.$count(schema.playlists, eq(schema.playlists.ownerId, userId)),
    db.$count(schema.reviews, eq(schema.reviews.userId, userId)),
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.type, r.n]));
  return { books: by.BOOK || 0, movies: by.MOVIE || 0, series: by.SERIES || 0, playlists, ratings: reviews };
}

/** Books finished this year (for the reading goal). */
export async function booksFinishedThisYear(userId, year = new Date().getFullYear()) {
  return db.$count(
    S,
    and(
      eq(S.userId, userId),
      eq(S.status, 'FINISHED'),
      sql`extract(year from ${S.finishedAt}) = ${year}`,
      sql`exists (select 1 from titles t where t.id = ${S.titleId} and t.type = 'BOOK')`,
    ),
  );
}

export async function getGoal(userId, year = new Date().getFullYear()) {
  const [g] = await db
    .select()
    .from(schema.readingGoals)
    .where(and(eq(schema.readingGoals.userId, userId), eq(schema.readingGoals.year, year)));
  return g ?? null;
}

export async function setGoal(userId, target, year = new Date().getFullYear()) {
  if (!target) {
    await db
      .delete(schema.readingGoals)
      .where(and(eq(schema.readingGoals.userId, userId), eq(schema.readingGoals.year, year)));
    return;
  }
  await db
    .insert(schema.readingGoals)
    .values({ userId, year, target })
    .onConflictDoUpdate({ target: [schema.readingGoals.userId, schema.readingGoals.year], set: { target } });
}

/** Genres a user finishes or rates highly most, strongest first. */
export async function favouriteGenres(userId, n = 6) {
  const [finished, reviews] = await Promise.all([
    listShelf(userId, { status: 'FINISHED' }),
    userReviews(userId),
  ]);
  const score = {};
  const add = (t, w) => t.genres.forEach((g, i) => (score[g] = (score[g] || 0) + w * (i === 0 ? 1 : 0.5)));
  finished.forEach((e) => add(e.title, 1));
  reviews.forEach((r) => r.rating >= 4 && add(r.title, r.rating - 3));
  return Object.entries(score)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([g]) => g);
}

/** Recent things a user did: shelf changes and ratings/reviews. */
export async function recentActivity(userId, n = 8) {
  const [shelf, reviews] = await Promise.all([listShelf(userId), userReviews(userId)]);
  const items = [
    ...shelf.map((e) => ({
      kind: 'shelf',
      at: e.updatedAt,
      status: e.status,
      favourite: e.favourite,
      title: e.title,
    })),
    ...reviews.map((r) => ({
      kind: r.body ? 'review' : 'rating',
      at: r.updatedAt,
      rating: r.rating,
      title: r.title,
    })),
  ];
  return items.sort((a, b) => b.at - a.at).slice(0, n);
}

/** Finished titles grouped by year → month for the history tab. */
export async function history(userId) {
  const finished = (await listShelf(userId, { status: 'FINISHED' })).sort(
    (a, b) => (b.finishedAt || b.updatedAt) - (a.finishedAt || a.updatedAt),
  );
  const groups = [];
  for (const e of finished) {
    const d = e.finishedAt || e.updatedAt;
    const key = d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    if (!groups.length || groups.at(-1).key !== key) groups.push({ key, items: [] });
    groups.at(-1).items.push(e);
  }
  return groups;
}

// ───────────── Settings ─────────────

export const profileInput = z.object({
  name: z.string().trim().min(1, 'Please enter a name').max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((v, ctx) => {
      const problem = usernameProblem(v);
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
  bio: z
    .string()
    .trim()
    .max(280, 'Bio can be up to 280 characters')
    .transform((v) => v || null),
  location: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null),
  isPrivate: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
});

export async function updateProfile(userId, data) {
  const [taken] = await db
    .select({ id: U.id })
    .from(U)
    .where(and(eq(U.username, data.username), ne(U.id, userId)));
  if (taken) return { username: 'That username is taken. Please pick another.' };
  await db.update(U).set(data).where(eq(U.id, userId));
  return null;
}

const MAX_UPLOAD = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

/** Resizes an uploaded photo to a 256×256 WebP and stores it. Returns an error message or null. */
export async function saveAvatar(userId, file) {
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) return 'Choose a photo first.';
  if (file.size > MAX_UPLOAD) return 'That photo is larger than 5 MB.';
  if (file.type && !IMAGE_TYPES.includes(file.type)) return 'Please upload a JPG, PNG, WebP or GIF image.';
  const sharp = (await import('sharp')).default;
  let data;
  try {
    data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(256, 256, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return 'That file doesn’t look like an image we can read.';
  }
  await db.transaction(async (tx) => {
    await tx
      .insert(schema.avatars)
      .values({ userId, mime: 'image/webp', data })
      .onConflictDoUpdate({
        target: schema.avatars.userId,
        set: { mime: 'image/webp', data, updatedAt: new Date() },
      });
    await tx
      .update(U)
      .set({ image: `/api/avatar/${userId}?v=${Date.now().toString(36)}` })
      .where(eq(U.id, userId));
  });
  return null;
}

export async function removeAvatar(userId) {
  await db.transaction(async (tx) => {
    await tx.delete(schema.avatars).where(eq(schema.avatars.userId, userId));
    await tx.update(U).set({ image: null }).where(eq(U.id, userId));
  });
}

export async function getAvatar(userId) {
  const [a] = await db.select().from(schema.avatars).where(eq(schema.avatars.userId, userId));
  return a ?? null;
}

/** Permanently deletes an account and everything attached to it, then fixes affected averages. */
export async function deleteAccount(userId) {
  const rated = await ratedTitleIds(userId);
  await db.delete(U).where(eq(U.id, userId)); // shelves, reviews, goals, photo… are removed by cascade
  await recomputeMany(rated);
}

// ───────────── Admin ─────────────

export const USERS_PAGE = 30;

export async function listUsers({ q = '', page = 1 }) {
  const where = q
    ? sql`(${U.name} ilike ${'%' + q + '%'} or ${U.username} ilike ${'%' + q + '%'} or ${U.email} ilike ${'%' + q + '%'})`
    : undefined;
  const [rows, total] = await Promise.all([
    db
      .select({
        id: U.id,
        name: U.name,
        username: U.username,
        email: U.email,
        image: U.image,
        role: U.role,
        isBanned: U.isBanned,
        isPrivate: U.isPrivate,
        createdAt: U.createdAt,
        shelved: sql`(select count(*)::int from shelf_items s where s.user_id = ${U.id})`,
        reviews: sql`(select count(*)::int from reviews r where r.user_id = ${U.id})`,
      })
      .from(U)
      .where(where)
      .orderBy(desc(U.createdAt))
      .limit(USERS_PAGE)
      .offset((Math.max(1, page) - 1) * USERS_PAGE),
    db.$count(U, where),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / USERS_PAGE)) };
}

export async function setRole(userId, role) {
  await db.update(U).set({ role }).where(eq(U.id, userId));
}

/** Suspends or restores an account. Their ratings leave (or rejoin) the title averages. */
export async function setBanned(userId, isBanned) {
  await db.update(U).set({ isBanned }).where(eq(U.id, userId));
  await recomputeMany(await ratedTitleIds(userId));
}

export async function getUserById(userId) {
  const [u] = await db.select().from(U).where(eq(U.id, userId));
  return u ?? null;
}

export async function countAdmins() {
  return db.$count(U, eq(U.role, 'ADMIN'));
}

/** Ids → catalog titles (helper for profile pages). */
export async function titlesFor(entries) {
  const { byId } = await getCatalog();
  return entries.map((e) => byId.get(e.titleId)).filter(Boolean);
}
