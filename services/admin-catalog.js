// Admin catalog operations: list, create, edit, delete and import titles.
import { and, asc, eq, ilike, isNull, or, sql, desc } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { slugify, uniqueSlug } from '@/db/slug';
import { ALL_MOTIFS, FONTS, designFor } from '@/lib/cover-palette';
import { invalidateCatalog, GENRE_LABELS } from './catalog';

const T = schema.titles;
export const PAGE_SIZE = 30;

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullable()
    .optional();
const optionalInt = (min, max) =>
  z.preprocess(
    (v) => (v === '' || v == null ? null : Number(v)),
    z.number().int().min(min).max(max).nullable(),
  );
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #7a1530');

/** Everything a title form can send. */
export const titleInput = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(200),
    creator: z.string().trim().min(1, 'Author / director is required').max(200),
    type: z.enum(['BOOK', 'MOVIE', 'SERIES']),
    year: optionalInt(1000, 2100),
    synopsis: optionalText(4000),
    coverUrl: z
      .string()
      .trim()
      .max(500)
      .refine(
        (v) => !v || /^https?:\/\/\S+$/i.test(v) || v.startsWith('/'),
        'Cover must be a web address (https://…)',
      )
      .transform((v) => v || null)
      .nullable()
      .optional(),
    isbn: optionalText(20),
    tmdbId: optionalInt(1, 100_000_000),
    baseRating: z.preprocess(
      (v) => (v === '' || v == null ? null : Number(v)),
      z.number().min(0).max(10).nullable(),
    ),
    genres: z.array(z.enum(Object.keys(GENRE_LABELS))).min(1, 'Pick at least one genre'),
    primaryGenre: z.enum(Object.keys(GENRE_LABELS)),
    color1: hex,
    color2: hex,
    coverFont: z.enum(FONTS.map((f) => f[0])),
    coverMotif: z.enum(ALL_MOTIFS),
  })
  .refine((d) => d.genres.includes(d.primaryGenre), {
    path: ['primaryGenre'],
    message: 'The main genre must be ticked',
  })
  .refine((d) => d.baseRating == null || d.type !== 'BOOK' || d.baseRating <= 5, {
    path: ['baseRating'],
    message: 'Book ratings are out of 5',
  });

/** Reads a submitted form into plain values for validation. */
export function formToInput(fd) {
  const o = Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith('$') && k !== 'genres'));
  o.genres = fd.getAll('genres');
  return o;
}

export async function catalogStats() {
  const [byType, missingCover, missingSynopsis, neverSynced] = await Promise.all([
    db
      .select({ type: T.type, n: sql`count(*)::int` })
      .from(T)
      .groupBy(T.type),
    db.$count(T, isNull(T.coverUrl)),
    db.$count(T, isNull(T.synopsis)),
    db.$count(T, isNull(T.metadataSyncedAt)),
  ]);
  const count = Object.fromEntries(byType.map((r) => [r.type, r.n]));
  return {
    books: count.BOOK || 0,
    movies: count.MOVIE || 0,
    series: count.SERIES || 0,
    missingCover,
    missingSynopsis,
    neverSynced,
  };
}

export async function listTitles({ q = '', type = '', missing = '', page = 1 }) {
  const conds = [];
  if (q) conds.push(or(ilike(T.title, `%${q}%`), ilike(T.creator, `%${q}%`), ilike(T.slug, `%${q}%`)));
  if (['BOOK', 'MOVIE', 'SERIES'].includes(type)) conds.push(eq(T.type, type));
  if (missing === 'cover') conds.push(isNull(T.coverUrl));
  if (missing === 'synopsis') conds.push(isNull(T.synopsis));
  const where = conds.length ? and(...conds) : undefined;
  const [rows, total] = await Promise.all([
    db
      .select({
        id: T.id,
        slug: T.slug,
        title: T.title,
        creator: T.creator,
        type: T.type,
        year: T.year,
        coverUrl: T.coverUrl,
        coverColors: T.coverColors,
        hasSynopsis: sql`${T.synopsis} is not null`,
        updatedAt: T.updatedAt,
      })
      .from(T)
      .where(where)
      .orderBy(q ? asc(T.title) : desc(T.updatedAt), asc(T.title))
      .limit(PAGE_SIZE)
      .offset((Math.max(1, page) - 1) * PAGE_SIZE),
    db.$count(T, where),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getTitleForEdit(id) {
  const [t] = await db.select().from(T).where(eq(T.id, id));
  if (!t) return null;
  const g = await db
    .select({ slug: schema.genres.slug, isPrimary: schema.titleGenres.isPrimary })
    .from(schema.titleGenres)
    .innerJoin(schema.genres, eq(schema.genres.id, schema.titleGenres.genreId))
    .where(eq(schema.titleGenres.titleId, id));
  return {
    ...t,
    genres: g.map((x) => x.slug),
    primaryGenre: g.find((x) => x.isPrimary)?.slug || g[0]?.slug || '',
  };
}

async function setGenres(tx, titleId, genres, primary) {
  const all = await tx.select().from(schema.genres);
  const ids = Object.fromEntries(all.map((g) => [g.slug, g.id]));
  await tx.delete(schema.titleGenres).where(eq(schema.titleGenres.titleId, titleId));
  await tx
    .insert(schema.titleGenres)
    .values(
      genres.filter((g) => ids[g]).map((g) => ({ titleId, genreId: ids[g], isPrimary: g === primary })),
    );
}

function toColumns(d) {
  return {
    title: d.title,
    creator: d.creator,
    type: d.type,
    year: d.year,
    synopsis: d.synopsis ?? null,
    coverUrl: d.coverUrl ?? null,
    isbn: d.isbn ?? null,
    tmdbId: d.tmdbId,
    baseRating: d.baseRating,
    coverColors: [d.color1, d.color2],
    coverFont: d.coverFont,
    coverMotif: d.coverMotif,
  };
}

async function freshSlug(title, type) {
  const base = slugify(title);
  const taken = new Set(
    (
      await db
        .select({ s: T.slug })
        .from(T)
        .where(ilike(T.slug, `${base}%`))
    ).map((r) => r.s),
  );
  return uniqueSlug(taken.has(base) ? `${base}-${type.toLowerCase()}` : base, taken);
}

export async function createTitle(d, extra = {}) {
  const slug = await freshSlug(d.title, d.type);
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(T)
      .values({ ...toColumns(d), slug, ...extra })
      .returning({ id: T.id });
    await setGenres(tx, row.id, d.genres, d.primaryGenre);
    return row.id;
  });
  invalidateCatalog();
  return { id, slug };
}

export async function updateTitle(id, d) {
  await db.transaction(async (tx) => {
    await tx.update(T).set(toColumns(d)).where(eq(T.id, id));
    await setGenres(tx, id, d.genres, d.primaryGenre);
  });
  invalidateCatalog();
}

export async function deleteTitle(id) {
  await db.delete(T).where(eq(T.id, id));
  invalidateCatalog();
}

/** Existing title with the same source key, or the same name + type. */
export async function findExisting({ sourceKey, title, type }) {
  const [row] = await db
    .select({ id: T.id, slug: T.slug })
    .from(T)
    .where(
      or(
        sourceKey ? eq(T.sourceKey, sourceKey) : sql`false`,
        and(sql`lower(${T.title}) = lower(${title})`, eq(T.type, type)),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Creates a title from an Open Library / TMDB result, with a designed fallback cover. */
export async function importTitle(candidate, genre) {
  const design = designFor(candidate.title, genre);
  const d = {
    title: candidate.title,
    creator: candidate.creator || 'Unknown',
    type: candidate.type,
    year: candidate.year ?? null,
    synopsis: candidate.synopsis ?? null,
    coverUrl: candidate.coverUrl ?? null,
    isbn: candidate.isbn ?? null,
    tmdbId: candidate.tmdbId ?? null,
    baseRating: null,
    genres: [genre],
    primaryGenre: genre,
    color1: design.coverColors[0],
    color2: design.coverColors[1],
    coverFont: design.coverFont,
    coverMotif: design.coverMotif,
  };
  return createTitle(titleInput.parse(d), {
    sourceKey: candidate.sourceKey,
    openLibraryId: candidate.openLibraryId ?? null,
    imdbId: candidate.imdbId ?? null,
    tvmazeId: candidate.tvmazeId ?? null,
    imdbRating: candidate.imdbRating ?? null,
    metadataSyncedAt: new Date(),
  });
}
