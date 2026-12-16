// Fills in missing covers, synopses, years, external ids and IMDb ratings
// from Open Library (books), TVmaze or TMDB (series) and OMDb or TMDB (movies).
// Only empty fields are filled, so anything typed in the admin area is never overwritten.
import { and, eq, isNull, or, inArray, asc, sql } from 'drizzle-orm';
import * as schema from './schema.js';
import { lookupBook, lookupScreen } from '../lib/metadata-sources.js';

const T = schema.titles;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Reads the optional service keys from the environment. */
export const keysFromEnv = (env = process.env) => ({
  tmdb: env.TMDB_API_KEY || '',
  omdb: env.OMDB_API_KEY || '',
});

/** Titles still missing a cover or synopsis. `retry` includes ones already looked up without success. */
export function needsSyncWhere({ retry = false, keys = {} } = {}) {
  const missing = or(isNull(T.coverUrl), isNull(T.synopsis));
  // Books (Open Library) and series (TVmaze) need no key; movies need an OMDb or TMDB key
  const typeOk = keys.tmdb || keys.omdb ? undefined : inArray(T.type, ['BOOK', 'SERIES']);
  return and(missing, retry ? undefined : isNull(T.metadataSyncedAt), typeOk);
}

export async function countNeedingSync(db, opts) {
  return db.$count(T, needsSyncWhere(opts));
}

/**
 * Syncs up to `limit` titles (or the given `ids`). Stops early when `deadline` (ms timestamp) passes.
 * If a service rejects its key (or hits its daily limit), that service is switched off for the rest
 * of the run and everything else carries on. Titles that then have no source are skipped, not marked.
 * Returns { checked, updated, notFound, failed, skipped, errors }.
 */
export async function syncMetadata(
  db,
  { limit = 25, ids, retry = false, keys = {}, deadline, log = () => {}, delayMs = 1100 } = {},
) {
  const rows = await db
    .select()
    .from(T)
    .where(ids ? inArray(T.id, ids) : needsSyncWhere({ retry, keys }))
    .orderBy(sql`${T.metadataSyncedAt} nulls first`, asc(T.createdAt))
    .limit(ids ? ids.length : limit);

  const result = { checked: 0, updated: 0, notFound: 0, failed: 0, skipped: 0, errors: [] };
  const active = { ...keys }; // keys still working in this run
  for (const t of rows) {
    if (deadline && Date.now() > deadline) break;
    if (t.type === 'MOVIE' && !active.tmdb && !active.omdb) {
      result.skipped++; // no movie source available: leave it for a later run
      continue;
    }
    result.checked++;
    try {
      const found =
        t.type === 'BOOK'
          ? await lookupBook({ title: t.title, creator: t.creator, openLibraryId: t.openLibraryId })
          : await lookupScreen(
              {
                title: t.title,
                type: t.type,
                year: t.year,
                tmdbId: t.tmdbId,
                imdbId: t.imdbId,
                tvmazeId: t.tvmazeId,
              },
              active,
            );

      const patch = { metadataSyncedAt: new Date() };
      if (found) {
        if (!t.coverUrl && found.coverUrl) patch.coverUrl = found.coverUrl;
        if (!t.synopsis && found.synopsis) patch.synopsis = found.synopsis;
        if (!t.year && found.year) patch.year = found.year;
        if (!t.openLibraryId && found.openLibraryId) patch.openLibraryId = found.openLibraryId;
        if (!t.isbn && found.isbn) patch.isbn = found.isbn;
        if (!t.tmdbId && found.tmdbId) patch.tmdbId = found.tmdbId;
        if (!t.imdbId && found.imdbId) patch.imdbId = found.imdbId;
        if (!t.tvmazeId && found.tvmazeId) patch.tvmazeId = found.tvmazeId;
        if (t.imdbRating == null && found.imdbRating != null) patch.imdbRating = found.imdbRating;
      }
      await db.update(T).set(patch).where(eq(T.id, t.id));
      const changed = Object.keys(patch).length > 1;
      if (changed) result.updated++;
      else result.notFound++;
      log(
        `${changed ? '✔' : '·'} ${t.title} (${t.type.toLowerCase()})${changed ? '' : ': nothing new found'}`,
      );
    } catch (e) {
      result.failed++;
      result.errors.push(`${t.title}: ${e.message}`);
      log(`✖ ${t.title}: ${e.message}`);
      const keyProblem = /401|Invalid API key|limit reached/i.test(e.message);
      if (keyProblem && /OMDb/i.test(e.message) && active.omdb) {
        active.omdb = '';
        log('  ↳ OMDb key not accepted: skipping movies (and IMDb ratings) for the rest of this run.');
      } else if (keyProblem && active.tmdb) {
        active.tmdb = '';
        log('  ↳ TMDB key not accepted: using TVmaze/OMDb for the rest of this run.');
      } else if (keyProblem) break;
    }
    // Be gentle: Open Library asks for ~1 request/second, TVmaze allows ~20 per 10 seconds
    await sleep(
      t.type === 'BOOK'
        ? delayMs
        : t.type === 'SERIES' && !active.tmdb
          ? Math.min(delayMs, 600)
          : Math.min(delayMs, 150),
    );
  }
  return result;
}
