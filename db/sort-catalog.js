// Re-sorts the titles already in the library, using the same free sources the grow command uses:
//   • Films and series: marks Indian ones (so they're on the Bollywood side) and un-marks ones the
//     sources clearly say aren't Indian (unless a known-title rule says they are).
//   • Every title: adds the genres its source lists but it's missing (a horror film missing from
//     Horror, say). Other genres are never removed.
// Then it runs the newer-genre rules (as "npm run catalog:genres" does).
//
//   npm run catalog:sort                         look everything up and sort it
//   npm run catalog:sort -- --dry-run            show what would change, change nothing
//   npm run catalog:sort -- --only movies        just one kind (books, movies or series)
//
// Every change is listed in catalog-sort-report.csv. Downloads are kept in data/.grow-cache, so a
// second run is quick; if OMDb's free daily limit (1,000 lookups) runs out, run it again tomorrow
// and it carries on where it stopped.
import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { poolConfig } from './connection.js';
import { tagNewGenres } from './tag-genres.js';
import { genresFor } from '../lib/genre-rules.js';
import { tvmazeIndexPage, showToCandidate } from '../lib/metadata-sources.js';
import {
  cachedGet,
  cachedOmdbById,
  cachedOmdbMovie,
  omdbUsed,
  isIndianMovie,
  isIndianShow,
  SUBJECT_HINTS,
  showGenres,
  omdbGenresToOurs,
} from './grow-cache.js';
import { csvCell } from '../lib/csv.js';

const OL = process.env.OL_BASE || 'https://openlibrary.org';

// Source genres that are too broad to add to a title that's already sorted: nearly every film is
// listed as a "Drama", "Crime" isn't the same as Mystery, and "Adventure" isn't the same as Action.
const TOO_BROAD = new Set(['drama', 'crime', 'adventure']);
const distinct = (names = []) => names.filter((n) => !TOO_BROAD.has(String(n).toLowerCase()));
const log = (s = '') => process.stdout.write(`${s}\n`);

export const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(the|a|an) /, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');

/** Book genres from Open Library subjects. "Nonfiction" never goes on a novel. */
export function bookGenresFromSubjects(subjects = []) {
  const fiction = subjects.some((s) => /fiction|novel/i.test(s));
  return [
    ...new Set(
      SUBJECT_HINTS.filter(([re]) => subjects.some((s) => re.test(s)))
        .map(([, g]) => g)
        .filter((g) => !(g === 'nonfiction' && fiction)),
    ),
  ];
}

/**
 * What should change for one title, given what its source says.
 * source: { genres: [...], indian: true | false | null (unknown) }
 * Returns { add: [...], remove: [...] }.
 */
export function plan(title, source, valid) {
  const have = new Set(title.genres);
  const screen = title.type !== 'BOOK';
  const add = source.genres.filter((g) => valid.has(g) && !have.has(g)).slice(0, 2);
  const remove = [];
  if (screen && source.indian === true && !have.has('indian')) add.push('indian');
  if (screen && source.indian === false && have.has('indian')) {
    // Keep it if a known-title or language rule would put it straight back.
    const without = { ...title, genres: title.genres.filter((g) => g !== 'indian') };
    const rule = genresFor(without).some((m) => m.genre === 'indian');
    const left = without.genres.length + add.length;
    if (!rule && left > 0) remove.push('indian');
  }
  return { add, remove };
}

async function seriesSources(titles) {
  const byId = new Map();
  const byName = new Map();
  for (let page = 0; page < 600; page++) {
    const shows = await tvmazeIndexPage(page, cachedGet);
    if (!shows) break;
    for (const raw of shows) {
      const s = showToCandidate(raw);
      const info = {
        genres: showGenres({ ...s, tvmazeGenres: distinct(s.tvmazeGenres) }).filter((g) => g !== 'drama'),
        indian: isIndianShow(s),
        year: s.year,
        id: s.tvmazeId,
      };
      byId.set(String(s.tvmazeId), info);
      const k = norm(s.title);
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push(info);
    }
    if (page % 40 === 39) log(`  Series · scanned ${(page + 1) * 250} TVmaze shows…`);
  }
  const out = new Map();
  for (const t of titles) {
    let info = t.tvmaze_id ? byId.get(String(t.tvmaze_id)) : null;
    if (!info) {
      // No TVmaze id: accept a single show with the same name from about the same year.
      const same = (byName.get(norm(t.title)) || []).filter(
        (x) => !t.year || !x.year || Math.abs(x.year - t.year) <= 1,
      );
      if (same.length === 1) info = same[0];
    }
    if (info) out.set(t.id, info);
  }
  return out;
}

async function movieSources(titles) {
  const key = process.env.OMDB_API_KEY;
  const out = new Map();
  if (!key) {
    log('  Movies · skipped: add OMDB_API_KEY to your .env file to sort movies.');
    return { out, left: titles.length };
  }
  let left = 0;
  let stopped = false;
  let done = 0;
  for (const t of titles) {
    if (stopped) {
      left++;
      continue;
    }
    let m = null;
    try {
      if (t.imdb_id) m = await cachedOmdbById(t.imdb_id, key);
      else {
        m = await cachedOmdbMovie(t.title, t.year, key);
        // Without an IMDb id, only trust a match with the same name and about the same year.
        if (m && (norm(m.title) !== norm(t.title) || (t.year && m.year && Math.abs(m.year - t.year) > 1)))
          m = null;
      }
    } catch (e) {
      if (/limit/i.test(e.message) || /invalid api key/i.test(e.message)) {
        log(
          /limit/i.test(e.message)
            ? "  Movies · OMDb's daily limit is used up. Run this again tomorrow to sort the rest."
            : '  Movies · OMDb says the API key is invalid. Check OMDB_API_KEY in .env.',
        );
        stopped = true;
        left++;
        continue;
      }
      log(`  Movies · ${t.title}: ${e.message}`);
      continue;
    }
    if (m) out.set(t.id, { genres: omdbGenresToOurs(distinct(m.omdbGenres)), indian: isIndianMovie(m) });
    if (++done % 100 === 0) log(`  Movies · looked up ${done}/${titles.length}`);
  }
  return { out, left };
}

async function bookSources(titles) {
  const out = new Map();
  let done = 0;
  for (const t of titles) {
    if (!t.open_library_id) continue;
    const w = await cachedGet(`${OL}/works/${t.open_library_id}.json`).catch(() => null);
    const subjects = (w?.subjects || []).filter((s) => typeof s === 'string');
    if (subjects.length) out.set(t.id, { genres: bookGenresFromSubjects(subjects), indian: null });
    if (++done % 100 === 0) log(`  Books · looked up ${done}/${titles.length}`);
  }
  return out;
}

const csv = csvCell;

export async function sortCatalog(pool, { dryRun = false, only = null } = {}) {
  const { rows: genreRows } = await pool.query('select id, slug, name from genres');
  const genreId = Object.fromEntries(genreRows.map((g) => [g.slug, g.id]));
  const genreName = Object.fromEntries(genreRows.map((g) => [g.slug, g.name]));
  const valid = new Set(Object.keys(genreId));
  const { rows: titles } = await pool.query(`
    select t.id, t.title, t.type::text as type, t.year, t.creator, t.synopsis,
      t.imdb_id, t.tvmaze_id, t.open_library_id,
      coalesce(array_agg(g.slug order by tg.is_primary desc) filter (where g.slug is not null), '{}') as genres
    from titles t
    left join title_genres tg on tg.title_id = t.id
    left join genres g on g.id = tg.genre_id
    group by t.id
    order by t.title`);
  const want = (k) => !only || only === k;
  const of = (type) => titles.filter((t) => t.type === type);

  log(`Looking up ${titles.length} titles${only ? ` (${only} only)` : ''}…\n`);
  const sources = new Map();
  let moviesLeft = 0;
  if (want('series')) for (const [k, v] of await seriesSources(of('SERIES'))) sources.set(k, v);
  if (want('movies')) {
    const { out, left } = await movieSources(of('MOVIE'));
    for (const [k, v] of out) sources.set(k, v);
    moviesLeft = left;
  }
  if (want('books')) for (const [k, v] of await bookSources(of('BOOK'))) sources.set(k, v);

  const changes = [];
  for (const t of titles) {
    const src = sources.get(t.id);
    if (!src) continue;
    const p = plan(t, src, valid);
    if (p.add.length || p.remove.length) changes.push({ t, ...p });
  }

  const marked = changes.filter((c) => c.add.includes('indian'));
  const unmarked = changes.filter((c) => c.remove.includes('indian'));
  const genreAdds = changes.filter((c) => c.add.some((g) => g !== 'indian'));
  const show = (list, fmt) => {
    for (const c of list.slice(0, 12)) log(`    ${fmt(c)}`);
    if (list.length > 12) log(`    …and ${list.length - 12} more (see catalog-sort-report.csv)`);
  };
  const name = (c) => `${c.t.type.padEnd(6)} ${c.t.title}${c.t.year ? ` (${c.t.year})` : ''}`;
  log(`\nFound a source for ${sources.size} of ${titles.length} titles.`);
  log(`\n  Now on the Bollywood side: ${marked.length}`);
  show(marked, name);
  log(`\n  Moved back to the Hollywood side: ${unmarked.length}`);
  show(unmarked, name);
  log(`\n  Missing genres added: ${genreAdds.length} titles`);
  show(
    genreAdds,
    (c) =>
      `${name(c)}  + ${c.add
        .filter((g) => g !== 'indian')
        .map((g) => genreName[g])
        .join(', ')}`,
  );

  writeFileSync(
    'catalog-sort-report.csv',
    [
      'type,title,year,genres before,added,removed',
      ...changes.map((c) =>
        [
          c.t.type,
          c.t.title,
          c.t.year,
          c.t.genres.map((g) => genreName[g]).join(' / '),
          c.add.map((g) => genreName[g]).join(' / '),
          c.remove.map((g) => genreName[g]).join(' / '),
        ]
          .map(csv)
          .join(','),
      ),
    ].join('\n'),
  );

  let added = 0;
  let removed = 0;
  if (!dryRun) {
    for (const c of changes) {
      const hadNone = c.t.genres.length === 0;
      for (const [i, g] of c.add.entries()) {
        const r = await pool.query(
          `insert into title_genres (title_id, genre_id, is_primary) values ($1, $2, $3) on conflict do nothing`,
          [c.t.id, genreId[g], hadNone && i === 0],
        );
        added += r.rowCount;
      }
      for (const g of c.remove) {
        const r = await pool.query(
          `delete from title_genres where title_id = $1 and genre_id = $2 returning is_primary`,
          [c.t.id, genreId[g]],
        );
        removed += r.rowCount;
        // If that was the main genre, the next one becomes the main genre.
        if (r.rows[0]?.is_primary)
          await pool.query(
            `update title_genres set is_primary = true
             where title_id = $1 and genre_id = (select genre_id from title_genres where title_id = $1 limit 1)`,
            [c.t.id],
          );
      }
    }
  }
  const rules = await tagNewGenres(pool, { dryRun, log: () => {} });
  return { changes: changes.length, added, removed, ruleTags: rules.added, moviesLeft, omdb: omdbUsed() };
}

// Run directly: npm run catalog:sort
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const i = args.findIndex((a) => a === '--only' || a.startsWith('--only='));
  const only = i < 0 ? null : args[i].includes('=') ? args[i].split('=')[1] : args[i + 1];
  if (only && !['books', 'movies', 'series'].includes(only)) {
    console.error('✖ --only must be books, movies or series.');
    process.exit(1);
  }
  const pool = new pg.Pool(poolConfig());
  pool.on('error', () => {});
  try {
    log(`\nSorting the library${dryRun ? ' (dry run: nothing is changed)' : ''}.`);
    log('The first run downloads a lot (it is kept, so later runs are quick).\n');
    const r = await sortCatalog(pool, { dryRun, only });
    log('');
    if (dryRun) log(`Dry run: ${r.changes} titles would change. Nothing was saved.`);
    else
      log(
        `✔ Sorted: ${r.added} genre tag${r.added === 1 ? '' : 's'} added, ${r.removed} removed` +
          (r.ruleTags ? `, plus ${r.ruleTags} from the newer-genre rules` : '') +
          '.',
      );
    if (r.moviesLeft)
      log(`• ${r.moviesLeft} movies weren't checked yet (OMDb limit). Run this again tomorrow.`);
    log('✔ Every change is listed in catalog-sort-report.csv (open it in Excel).');
    if (!dryRun) log('✔ Restart the site (or wait 5 minutes) to see the changes.');
  } catch (e) {
    log(`\n✖ ${e.message}`);
    log('Nothing that was already saved is lost. Fix the problem above and run the command again.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
