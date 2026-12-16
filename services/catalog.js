// Catalog service: everything pages need to know about titles and genres.
// Reads from the database. The full catalog is small enough to keep in memory, so it is
// loaded once and cached for a few minutes; admin edits clear the cache immediately.
import { sql, eq, asc, desc } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

export const GENRE_LABELS = {
  romance: 'Romance',
  thriller: 'Thriller',
  horror: 'Horror',
  mystery: 'Mystery & Crime',
  fantasy: 'Fantasy',
  scifi: 'Sci-Fi',
  drama: 'Drama',
  comedy: 'Comedy',
  nonfiction: 'Non-Fiction',
  classics: 'Classics',
  action: 'Action & Adventure',
  documentary: 'Documentary',
  // Added later (each has its own tab)
  'psychological-thriller': 'Psychological Thriller',
  'psychological-horror': 'Psychological Horror',
  gore: 'Gore',
  'young-adult': 'Young Adult',
  'graphic-novels': 'Graphic Novels & Manga',
  'self-help': 'Self-Help',
  animation: 'Animation & Anime',
  historical: 'Historical & War',
  family: 'Family & Kids',
  superhero: 'Superhero',
  indian: 'Bollywood & Indian',
};

const TYPE_LABEL = { BOOK: 'Book', MOVIE: 'Movie', SERIES: 'Series' };
const CACHE_MS = 5 * 60 * 1000;

/** Shapes a database row into what components use. */
function toView(r) {
  return {
    id: r.id,
    slug: r.slug,
    sourceKey: r.sourceKey,
    title: r.title,
    creator: r.creator,
    type: TYPE_LABEL[r.type],
    year: r.year,
    // Editorial rating until enough readers have rated it (Phase 2 adds user ratings)
    rating: r.ratingCount >= 5 ? (r.type === 'BOOK' ? r.ratingAvg : r.ratingAvg * 2) : (r.baseRating ?? 0),
    genres: (r.genres || []).filter(Boolean),
    colors: r.coverColors?.length === 2 ? r.coverColors : ['#7a1530', '#3a0d1d'],
    font: r.coverFont || 'f-serif',
    motif: r.coverMotif || 'book',
    coverUrl: r.coverUrl,
    hasSynopsis: Boolean(r.hasSynopsis),
    popularity: r.popularity ?? 0,
    ratingCount: r.ratingCount ?? 0,
  };
}

let cache = null; // { at, data }

async function fetchCatalog() {
  const rows = await db
    .select({
      id: schema.titles.id,
      slug: schema.titles.slug,
      sourceKey: schema.titles.sourceKey,
      type: schema.titles.type,
      title: schema.titles.title,
      creator: schema.titles.creator,
      year: schema.titles.year,
      coverUrl: schema.titles.coverUrl,
      coverColors: schema.titles.coverColors,
      coverFont: schema.titles.coverFont,
      coverMotif: schema.titles.coverMotif,
      baseRating: schema.titles.baseRating,
      popularity: schema.titles.popularity,
      ratingAvg: schema.titles.ratingAvg,
      ratingCount: schema.titles.ratingCount,
      hasSynopsis: sql`${schema.titles.synopsis} is not null`,
      genres: sql`array_agg(${schema.genres.slug} order by ${schema.titleGenres.isPrimary} desc, ${schema.genres.slug})`,
    })
    .from(schema.titles)
    .leftJoin(schema.titleGenres, eq(schema.titleGenres.titleId, schema.titles.id))
    .leftJoin(schema.genres, eq(schema.genres.id, schema.titleGenres.genreId))
    .groupBy(schema.titles.id)
    .orderBy(asc(schema.titles.createdAt), desc(schema.titles.popularity), asc(schema.titles.title));

  const titles = rows.map(toView);
  const byId = new Map(titles.map((t) => [t.id, t]));
  const links = await db.select().from(schema.titleLinks);
  const pairs = links
    .map((l) => [byId.get(l.sourceId), byId.get(l.adaptationId), l.id])
    .filter(([a, b]) => a && b)
    .sort((x, y) => titles.indexOf(x[0]) - titles.indexOf(y[0]));

  return {
    titles,
    byId,
    bySlug: new Map(titles.map((t) => [t.slug, t])),
    bySource: new Map(titles.filter((t) => t.sourceKey).map((t) => [t.sourceKey, t])),
    pairs,
  };
}

/** The whole catalog (cached). */
export async function getCatalog() {
  if (!cache || Date.now() - cache.at > CACHE_MS) cache = { at: Date.now(), data: await fetchCatalog() };
  return cache.data;
}

/** Call after any change to titles so pages show it straight away. */
export function invalidateCatalog() {
  cache = null;
}

// ───────────── Pure helpers (work on lists of titles) ─────────────

export const isBook = (t) => t.type === 'Book';
export const isScreen = (t) => t.type !== 'Book';
export const hasGenre =
  (...g) =>
  (t) =>
    t.genres.some((x) => g.includes(x));

/** Books are rated out of 5 and screen titles out of 10; this puts them on one scale. */
export const score = (t) => t.rating / (isBook(t) ? 5 : 10);

/** Highest-scoring titles first. */
export const best = (list, n) => [...list].sort((a, b) => score(b) - score(a)).slice(0, n);

/** Repeatable shuffle: same seed, same order (keeps pages stable between visits). */
export function shuffle(list, seed) {
  const a = [...list];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ───────────── Queries ─────────────

export async function allTitles() {
  return (await getCatalog()).titles;
}

export async function getTitleBySlug(slug) {
  return (await getCatalog()).bySlug.get(slug) ?? null;
}

/** Full record for a title page, including synopsis and external ids. */
export async function getTitleDetail(slug) {
  const cat = await getCatalog();
  const t = cat.bySlug.get(slug);
  if (!t) return null;
  const [row] = await db
    .select({
      synopsis: schema.titles.synopsis,
      isbn: schema.titles.isbn,
      openLibraryId: schema.titles.openLibraryId,
      tmdbId: schema.titles.tmdbId,
      imdbId: schema.titles.imdbId,
      imdbRating: schema.titles.imdbRating,
    })
    .from(schema.titles)
    .where(eq(schema.titles.id, t.id));
  const adaptations = cat.pairs.filter(([b]) => b.id === t.id).map(([, s]) => s);
  const basedOn = cat.pairs.filter(([, s]) => s.id === t.id).map(([b]) => b);
  return { ...t, ...row, adaptations, basedOn };
}

/** Titles from the starter catalog by their original ids (used by starter playlists). */
export async function getBySourceKeys(keys) {
  const { bySource } = await getCatalog();
  return keys.map((k) => bySource.get(k)).filter(Boolean);
}

/** Find titles by exact name; "Name@Type" picks a type when a name is shared. */
export async function findByNames(...names) {
  const { titles } = await getCatalog();
  return names
    .map((n) => {
      const [title, type] = n.split('@');
      return titles.find((t) => t.title === title && (!type || t.type === type));
    })
    .filter(Boolean);
}

export async function countByGenre(genre) {
  return (await allTitles()).filter((t) => t.genres.includes(genre)).length;
}

/** Book ↔ screen adaptation pairs: [book, screenTitle, linkId]. */
export async function adaptationPairs() {
  return (await getCatalog()).pairs;
}

/** Similar titles: same main genre, well rated, in a stable order. */
export async function similarTitles(t, n = 6) {
  const titles = await allTitles();
  const pool = best(
    titles.filter((x) => x.id !== t.id && x.genres[0] === t.genres[0]),
    24,
  );
  return shuffle(pool, t.title.length).slice(0, n);
}

/** Other works by the same author / director. */
export async function moreByCreator(t, n = 12) {
  const first = t.creator.split(/ & |, /)[0];
  return (await allTitles()).filter((x) => x.id !== t.id && x.creator.includes(first)).slice(0, n);
}

/**
 * Typo-tolerant, ranked search over titles, creators and genres.
 * Uses PostgreSQL trigram matching, so "hary poter" still finds "Harry Potter".
 */
export async function searchTitles(q, { limit = 8, type } = {}) {
  const term = String(q || '')
    .trim()
    .slice(0, 80);
  if (!term) return [];
  const T = schema.titles;
  const like = `%${term.replace(/[%_\\]/g, (c) => '\\' + c)}%`;
  const rank = sql`greatest(
      word_similarity(${term}, ${T.title}) * 1.1,
      similarity(${T.title}, ${term}),
      word_similarity(${term}, ${T.creator}) * 0.8,
      case when ${T.title} ilike ${term + '%'} then 1.2 when ${T.title} ilike ${like} then 0.9 else 0 end,
      case when ${T.creator} ilike ${like} then 0.8 else 0 end,
      case when exists (
        select 1 from ${schema.titleGenres} tg join ${schema.genres} g on g.id = tg.genre_id
        where tg.title_id = ${T.id} and g.name ilike ${like}) then 0.5 else 0 end
    )`;
  const rows = await db
    .select({ id: T.id, rank })
    .from(T)
    .where(sql`${rank} > 0.5 ${type ? sql`and ${T.type} = ${type}` : sql``}`)
    .orderBy(
      sql`${rank} desc`,
      sql`coalesce(${T.baseRating}, 0) / (case when ${T.type} = 'BOOK' then 5 else 10 end) desc`,
      asc(T.title),
    )
    .limit(limit);
  const { byId } = await getCatalog();
  return rows.map((r) => byId.get(r.id)).filter(Boolean);
}
