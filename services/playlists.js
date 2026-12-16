// Playlists: mixed lists of books, movies and series that members create, share and like.
import { and, asc, desc, eq, inArray, sql, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { THEMES, themeByKey } from '@/lib/playlist-themes';
import { getCatalog } from './catalog';
import { likeEscape } from '@/lib/request';

const P = schema.playlists;
const I = schema.playlistItems;
const L = schema.playlistLikes;
const U = schema.users;

export const MAX_PLAYLISTS = 100;
export const MAX_ITEMS = 300;

const isAdmin = (user) => user?.role === 'ADMIN';
const isStaff = (user) => user?.role === 'ADMIN' || user?.role === 'MODERATOR';

export const playlistInput = z.object({
  name: z.string().trim().min(1, 'Give your playlist a name.').max(60, 'Use at most 60 characters.'),
  description: z
    .string()
    .trim()
    .max(400, 'Use at most 400 characters.')
    .optional()
    .transform((v) => v || null),
  theme: z.enum(THEMES.map((t) => t.key)).optional(),
  isPublic: z.boolean().default(true),
});

const likeCount = sql`(select count(*)::int from playlist_likes pl where pl.playlist_id = ${P.id})`;
const itemCount = sql`(select count(*)::int from playlist_items pi where pi.playlist_id = ${P.id})`;

/** Adds item info (count, types, first covers) to playlist rows. */
async function withItems(rows, { coverCount = 4 } = {}) {
  if (!rows.length) return [];
  const items = await db
    .select({ playlistId: I.playlistId, titleId: I.titleId })
    .from(I)
    .where(
      inArray(
        I.playlistId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(I.position));
  const { byId } = await getCatalog();
  const grouped = new Map(rows.map((r) => [r.id, []]));
  for (const it of items) {
    const t = byId.get(it.titleId);
    if (t) grouped.get(it.playlistId).push(t);
  }
  return rows.map((r) => {
    const titles = grouped.get(r.id);
    return {
      ...r,
      count: titles.length,
      types: [...new Set(titles.map((t) => t.type))].sort(),
      covers: titles.slice(0, coverCount),
      titles,
    };
  });
}

const cardFields = {
  id: P.id,
  name: P.name,
  description: P.description,
  background: P.background,
  art: P.art,
  icon: P.icon,
  isPublic: P.isPublic,
  featured: P.featured,
  seedKey: P.seedKey,
  ownerId: P.ownerId,
  createdAt: P.createdAt,
  updatedAt: P.updatedAt,
  likes: likeCount,
  ownerName: U.name,
  ownerUsername: U.username,
  ownerImage: U.image,
};

const SORTS = {
  recent: [desc(P.updatedAt)],
  az: [asc(sql`lower(${P.name})`)],
  size: [desc(itemCount), desc(P.updatedAt)],
  liked: [desc(likeCount), desc(P.updatedAt)],
  featured: [desc(P.createdAt)],
};

/**
 * Playlists for the hub, profiles and the home page.
 * scope: 'mine' (ownerId), 'owner' (ownerId, public only unless includePrivate), 'liked' (likedBy),
 *        'featured', 'community' (public, not featured).
 */
export async function listPlaylists({
  scope = 'featured',
  ownerId,
  likedBy,
  includePrivate = false,
  type,
  sort = 'recent',
  q,
  limit = 60,
} = {}) {
  const conds = [eq(U.isBanned, false)];
  if (scope === 'mine' || scope === 'owner') {
    conds.push(eq(P.ownerId, ownerId));
    if (!includePrivate) conds.push(eq(P.isPublic, true));
  } else if (scope === 'liked') {
    conds.push(eq(P.isPublic, true));
    conds.push(
      sql`exists (select 1 from playlist_likes x where x.playlist_id = ${P.id} and x.user_id = ${likedBy})`,
    );
  } else if (scope === 'featured') {
    conds.push(eq(P.isPublic, true), eq(P.featured, true));
  } else if (scope === 'community') {
    conds.push(eq(P.isPublic, true), eq(P.featured, false));
    conds.push(sql`${itemCount} > 0`);
  }
  if (q) conds.push(or(ilike(P.name, `%${likeEscape(q)}%`), ilike(P.description, `%${likeEscape(q)}%`)));
  const rows = await db
    .select(cardFields)
    .from(P)
    .innerJoin(U, eq(U.id, P.ownerId))
    .where(and(...conds))
    .orderBy(...(SORTS[scope === 'featured' && sort === 'recent' ? 'featured' : sort] || SORTS.recent))
    .limit(type ? Math.max(limit * 3, 200) : limit);
  let list = await withItems(rows);
  if (type) list = list.filter((p) => p.types.includes(type)).slice(0, limit);
  return list;
}

/** Can this viewer see / change this playlist? */
export function access(p, viewer) {
  const isOwner = Boolean(viewer && p.ownerId === viewer.id);
  return {
    isOwner,
    canView: p.isPublic || isOwner || isStaff(viewer),
    canEdit: isOwner || isAdmin(viewer),
    canFeature: isStaff(viewer),
  };
}

/** One playlist with its titles, or null if it doesn't exist or the viewer can't see it. */
export async function getPlaylist(id, viewer) {
  if (!id || typeof id !== 'string' || id.length > 64) return null;
  const [row] = await db
    .select({ ...cardFields, ownerBanned: U.isBanned })
    .from(P)
    .innerJoin(U, eq(U.id, P.ownerId))
    .where(eq(P.id, id));
  if (!row) return null;
  const a = access(row, viewer);
  if (!a.canView || (row.ownerBanned && !isStaff(viewer))) return null;
  const items = await db.select().from(I).where(eq(I.playlistId, id)).orderBy(asc(I.position));
  const { byId } = await getCatalog();
  const entries = items.map((it) => ({ ...it, title: byId.get(it.titleId) })).filter((e) => e.title);
  const [liked] = viewer
    ? await db
        .select({ x: L.userId })
        .from(L)
        .where(and(eq(L.playlistId, id), eq(L.userId, viewer.id)))
    : [];
  return {
    ...row,
    ...a,
    items: entries,
    count: entries.length,
    types: [...new Set(entries.map((e) => e.title.type))].sort(),
    liked: Boolean(liked),
  };
}

async function ownedOrAdmin(id, user) {
  const [p] = await db.select().from(P).where(eq(P.id, id));
  if (!p || !user) return null;
  return access(p, user).canEdit ? p : null;
}

const touch = (id, tx = db) => tx.update(P).set({ updatedAt: new Date() }).where(eq(P.id, id));

export async function countPlaylists(userId) {
  const [r] = await db
    .select({ n: sql`count(*)::int` })
    .from(P)
    .where(eq(P.ownerId, userId));
  return r.n;
}

/** Creates a playlist. Returns { playlist } or { errors }. Optionally adds titles straight away. */
export async function createPlaylist(user, input, { titleIds = [] } = {}) {
  const parsed = playlistInput.safeParse(input);
  if (!parsed.success)
    return { errors: Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])) };
  if ((await countPlaylists(user.id)) >= MAX_PLAYLISTS)
    return { errors: { form: `You can have up to ${MAX_PLAYLISTS} playlists. Delete one to make room.` } };
  const theme = themeByKey(parsed.data.theme);
  const [playlist] = await db
    .insert(P)
    .values({
      ownerId: user.id,
      name: parsed.data.name,
      description: parsed.data.description,
      // Sharing publicly needs a confirmed email; until then new playlists are kept private.
      isPublic: parsed.data.isPublic && Boolean(user.emailVerified),
      background: theme.background,
      art: theme.art,
    })
    .returning();
  const { byId } = await getCatalog();
  const valid = [...new Set(titleIds)].filter((t) => byId.has(t)).slice(0, MAX_ITEMS);
  if (valid.length)
    await db
      .insert(I)
      .values(valid.map((titleId, position) => ({ playlistId: playlist.id, titleId, position })));
  return { playlist };
}

export async function updatePlaylist(id, user, input) {
  const p = await ownedOrAdmin(id, user);
  if (!p) return { errors: { form: 'You can’t edit this playlist.' } };
  const parsed = playlistInput.safeParse(input);
  if (!parsed.success)
    return { errors: Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])) };
  if (parsed.data.isPublic && !p.isPublic && !user.emailVerified)
    return {
      errors: { isPublic: 'Confirm your email to make playlists public. You can keep it private for now.' },
    };
  const set = {
    name: parsed.data.name,
    description: parsed.data.description,
    isPublic: parsed.data.isPublic,
    updatedAt: new Date(),
  };
  if (parsed.data.theme) {
    const theme = themeByKey(parsed.data.theme);
    Object.assign(set, { background: theme.background, art: theme.art, icon: null });
  }
  if (!parsed.data.isPublic) set.featured = false;
  await db.update(P).set(set).where(eq(P.id, id));
  return { ok: true };
}

export async function deletePlaylist(id, user) {
  const p = await ownedOrAdmin(id, user);
  if (!p) return false;
  await db.delete(P).where(eq(P.id, id));
  return true;
}

/** Adds a title to the end. Returns { ok } or { error }. */
export async function addTitle(id, user, titleId) {
  const p = await ownedOrAdmin(id, user);
  if (!p) return { error: 'You can’t change this playlist.' };
  const { byId } = await getCatalog();
  if (!byId.has(titleId)) return { error: 'That title doesn’t exist.' };
  return db.transaction(async (tx) => {
    const [agg] = await tx
      .select({ n: sql`count(*)::int`, max: sql`coalesce(max(${I.position}), -1)::int` })
      .from(I)
      .where(eq(I.playlistId, id));
    if (agg.n >= MAX_ITEMS) return { error: `A playlist can hold up to ${MAX_ITEMS} titles.` };
    const [row] = await tx
      .insert(I)
      .values({ playlistId: id, titleId, position: agg.max + 1 })
      .onConflictDoNothing()
      .returning();
    if (!row) return { error: `Already in “${p.name}”.`, already: true };
    await touch(id, tx);
    return { ok: true };
  });
}

export async function removeTitle(id, user, titleId) {
  const p = await ownedOrAdmin(id, user);
  if (!p) return { error: 'You can’t change this playlist.' };
  await db.delete(I).where(and(eq(I.playlistId, id), eq(I.titleId, titleId)));
  await touch(id);
  return { ok: true };
}

/** Moves a title: 'up', 'down', 'top', 'bottom' or a 0-based index. Renumbers positions 0..n-1. */
export async function moveTitle(id, user, titleId, to) {
  const p = await ownedOrAdmin(id, user);
  if (!p) return { error: 'You can’t change this playlist.' };
  return db.transaction(async (tx) => {
    const order = (
      await tx.select({ t: I.titleId }).from(I).where(eq(I.playlistId, id)).orderBy(asc(I.position))
    ).map((r) => r.t);
    const from = order.indexOf(titleId);
    if (from < 0) return { error: 'That title isn’t in this playlist.' };
    let dest =
      to === 'up'
        ? from - 1
        : to === 'down'
          ? from + 1
          : to === 'top'
            ? 0
            : to === 'bottom'
              ? order.length - 1
              : Number(to);
    if (!Number.isInteger(dest)) return { error: 'Unknown move.' };
    dest = Math.max(0, Math.min(order.length - 1, dest));
    if (dest === from) return { ok: true };
    order.splice(from, 1);
    order.splice(dest, 0, titleId);
    // Two passes avoid clashing positions while renumbering.
    await tx
      .update(I)
      .set({ position: sql`${I.position} + 100000` })
      .where(eq(I.playlistId, id));
    for (const [i, t] of order.entries())
      await tx
        .update(I)
        .set({ position: i })
        .where(and(eq(I.playlistId, id), eq(I.titleId, t)));
    await touch(id, tx);
    return { ok: true };
  });
}

export async function setNote(id, user, titleId, note) {
  const p = await ownedOrAdmin(id, user);
  if (!p) return { error: 'You can’t change this playlist.' };
  const text =
    String(note ?? '')
      .trim()
      .slice(0, 200) || null;
  await db
    .update(I)
    .set({ note: text })
    .where(and(eq(I.playlistId, id), eq(I.titleId, titleId)));
  return { ok: true, note: text };
}

/** Likes or un-likes a playlist you can see (not your own). Returns { liked, likes }. */
export async function toggleLike(id, user, like) {
  const [p] = await db.select().from(P).where(eq(P.id, id));
  if (!p || !access(p, user).canView) return { error: 'Playlist not found.' };
  if (p.ownerId === user.id) return { error: 'You can’t like your own playlist.' };
  if (like) await db.insert(L).values({ userId: user.id, playlistId: id }).onConflictDoNothing();
  else await db.delete(L).where(and(eq(L.userId, user.id), eq(L.playlistId, id)));
  const [r] = await db
    .select({ n: sql`count(*)::int` })
    .from(L)
    .where(eq(L.playlistId, id));
  return { liked: like, likes: r.n };
}

export async function setFeatured(id, user, featured) {
  if (!isStaff(user)) return { error: 'Only staff can feature playlists.' };
  const [p] = await db.select().from(P).where(eq(P.id, id));
  if (!p) return { error: 'Playlist not found.' };
  if (featured && !p.isPublic) return { error: 'Only public playlists can be featured.' };
  await db.update(P).set({ featured }).where(eq(P.id, id));
  return { ok: true };
}

/** Your playlists, each marked with whether it already holds this title (for the Add to Playlist menu). */
export async function playlistsForTitle(userId, titleId) {
  const rows = await db
    .select({
      id: P.id,
      name: P.name,
      background: P.background,
      isPublic: P.isPublic,
      count: itemCount,
      has: sql`exists (select 1 from playlist_items x where x.playlist_id = ${P.id} and x.title_id = ${titleId})`,
    })
    .from(P)
    .where(eq(P.ownerId, userId))
    .orderBy(desc(P.updatedAt));
  return rows.map((r) => ({ ...r, has: Boolean(r.has) }));
}

/** Public playlists that include a title (shown on title pages). */
export async function playlistsWithTitle(titleId, limit = 6) {
  const rows = await db
    .select(cardFields)
    .from(P)
    .innerJoin(U, eq(U.id, P.ownerId))
    .where(
      and(
        eq(P.isPublic, true),
        eq(U.isBanned, false),
        sql`exists (select 1 from playlist_items x where x.playlist_id = ${P.id} and x.title_id = ${titleId})`,
      ),
    )
    .orderBy(desc(P.featured), desc(likeCount), desc(P.updatedAt))
    .limit(limit);
  return withItems(rows);
}

/** A starter playlist by its seed key (used for home page rows like "Desi Favourites"): { id, titles }. */
export async function seededPlaylist(seedKey) {
  const [p] = await db.select({ id: P.id, isPublic: P.isPublic }).from(P).where(eq(P.seedKey, seedKey));
  if (!p || !p.isPublic) return { id: null, titles: [] };
  const items = await db
    .select({ t: I.titleId })
    .from(I)
    .where(eq(I.playlistId, p.id))
    .orderBy(asc(I.position));
  const { byId } = await getCatalog();
  return { id: p.id, titles: items.map((i) => byId.get(i.t)).filter(Boolean) };
}
