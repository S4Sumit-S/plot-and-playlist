// Grows the library with popular, well-rated books, movies and series from free sources:
//   Books   → Open Library (most-read books per genre, plus well-known Indian authors), with reader ratings
//   Series  → TVmaze (its full show list, filtered by rating and popularity), with TVmaze ratings
//   Movies  → the film list in data/movie-seeds.json, looked up on OMDb (needs OMDB_API_KEY), with IMDb ratings
//
//   npm run catalog:grow                        about 1,000 new titles (450 books, 300 movies, 250 series)
//   npm run catalog:grow -- --books 200         choose how many of each (--movies, --series too)
//   npm run catalog:grow -- --only series       just one kind (books, movies or series)
//   npm run catalog:grow -- --dry-run           show what would be added, change nothing
//   npm run catalog:grow -- --more              add another batch on top of what was added before
//   npm run catalog:grow -- --genres            fill every genre tab evenly to ~40 titles of each kind; on
//                                               Movies & Series both the Hollywood and the Bollywood side
//                                               (as far as the sources have titles); --per-genre 60 for more
//
// The numbers are totals: running it again only tops up what's missing (for example the movies left
// when OMDb's free daily limit of 1,000 lookups runs out), so running it twice by accident is harmless.
// Titles already in the library are skipped, and downloads are kept in data/.grow-cache.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';
import { poolConfig } from './connection.js';
import { slugify, uniqueSlug } from './slug.js';
import { tagNewGenres } from './tag-genres.js';
import { INDIAN_AUTHORS } from '../lib/genre-rules.js';
import { designFor, guessGenreFromNames } from '../lib/cover-palette.js';
import {
  discoverBooks,
  bookDescription,
  tvmazeIndexPage,
  tvmazeCreators,
  showToCandidate,
} from '../lib/metadata-sources.js';
import { SECTIONS } from '../lib/genres.js';
import {
  cachedGet,
  cachedOmdbMovie,
  omdbUsed,
  isIndianMovie,
  isIndianShow,
  SUBJECT_HINTS,
  showGenres,
} from './grow-cache.js';

// ───────────── Settings ─────────────

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return fallback;
  return args[i].includes('=') ? args[i].split('=')[1] : args[i + 1];
};
const only = arg('only', null);
const want = (kind) => !only || only === kind;
const TARGET = {
  books: want('books') ? Number(arg('books', 450)) : 0,
  movies: want('movies') ? Number(arg('movies', 300)) : 0,
  series: want('series') ? Number(arg('series', 250)) : 0,
};
const DRY = args.includes('--dry-run');
const GENRES_MODE = args.includes('--genres');
const PER_GENRE = Number(arg('per-genre', 40));
const MORE = args.includes('--more');

const BOOK_PLAN = [
  ['romance', ['romance']],
  ['thriller', ['thriller', 'suspense']],
  ['horror', ['horror']],
  ['mystery', ['detective', 'mystery']],
  ['fantasy', ['fantasy']],
  ['scifi', ['science fiction']],
  ['drama', ['literary fiction', 'family']],
  ['classics', ['classic literature', 'classics']],
  ['nonfiction', ['biography', 'history', 'self-help', 'popular science']],
  ['comedy', ['humor', 'humorous fiction']],
];

// For --genres: Open Library subjects for the newer book genres (the parent genre is added too).
const GENRE_BOOK_PLAN = [
  ['psychological-thriller', ['psychological thrillers', 'psychological fiction'], 'thriller'],
  ['psychological-horror', ['psychological horror', 'haunted houses'], 'horror'],
  ['gore', ['splatterpunk', 'horror tales'], 'horror'],
  ['young-adult', ['young adult fiction', 'teen fiction'], null],
  ['graphic-novels', ['graphic novels', 'manga', 'comic books, strips'], null],
  ['self-help', ['self-help', 'personal development'], 'nonfiction'],
];
const BOOK_SUBJECTS = Object.fromEntries([
  ...BOOK_PLAN.map(([g, subjects]) => [g, { subjects, parent: null }]),
  ...GENRE_BOOK_PLAN.map(([g, subjects, parent]) => [g, { subjects, parent }]),
]);
const JUNK =
  /box ?set|boxed|collection|omnibus|complete (works|novels)|summary|study guide|sparknotes|cliffs ?notes|workbook|coloring|\btrilogy\b|\bbooks? \d+\s*[-–&]/i;

// ───────────── What's already in the library ─────────────

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(the|a|an) /, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
const surname = (creator) =>
  norm(
    String(creator || '')
      .split(/ & |, /)[0]
      .split(' ')
      .pop(),
  );

class Library {
  constructor(rows) {
    this.ids = new Set();
    this.byTitle = new Map();
    this.slugs = new Set(rows.map((r) => r.slug));
    rows.forEach((r) => this.add(r));
  }
  add(r) {
    for (const k of [
      r.sourceKey,
      r.imdbId && `imdb:${r.imdbId}`,
      r.tvmazeId && `tvmaze:${r.tvmazeId}`,
      r.openLibraryId && `ol:${r.openLibraryId}`,
    ])
      if (k) this.ids.add(k);
    const key = `${r.type}|${norm(r.title)}`;
    if (!this.byTitle.has(key)) this.byTitle.set(key, []);
    this.byTitle.get(key).push(r);
  }
  /** Already have it? Same source id, or same name and type (and the same author / about the same year). */
  has(c) {
    const ids = [c.sourceKey, c.imdbId && `imdb:${c.imdbId}`, c.tvmazeId && `tvmaze:${c.tvmazeId}`];
    if (c.openLibraryId) ids.push(`ol:${c.openLibraryId}`);
    if (ids.some((k) => k && this.ids.has(k))) return true;
    const same = this.byTitle.get(`${c.type}|${norm(c.title)}`) || [];
    return same.some((r) =>
      c.type === 'BOOK'
        ? !r.creator || !c.creator || surname(r.creator) === surname(c.creator)
        : !r.year || !c.year || Math.abs(r.year - c.year) <= 1,
    );
  }
  slugFor(title, type) {
    const base = slugify(title) || 'title';
    const preferred = this.slugs.has(base) ? `${base}-${type.toLowerCase()}` : base;
    return uniqueSlug(preferred, this.slugs);
  }
}

// ───────────── Finding titles ─────────────

const log = (s) => process.stdout.write(`${s}\n`);
const genresFromSubjects = (subjects, primary) => {
  const extra = SUBJECT_HINTS.filter(([re]) => subjects.some((s) => re.test(s))).map(([, g]) => g);
  return [...new Set([primary, ...extra])].slice(0, 3);
};
const goodBook = (b) =>
  b.hasCover &&
  b.authors.length &&
  b.rating &&
  b.title.length <= 90 &&
  !JUNK.test(b.title) &&
  (!b.languages.length || b.languages.includes('eng'));

async function findBooks(lib, target) {
  if (!target) return [];
  const indianQuota = Math.min(60, Math.round(target * 0.12));
  const perGenre = Math.ceil((target - indianQuota) / BOOK_PLAN.length);
  const picked = [];
  const pick = (b, genres) => {
    const c = { ...b, genres };
    if (lib.has(c)) return false;
    lib.add({ ...c, slug: '' });
    picked.push(c);
    return true;
  };

  for (const [genre, subjects] of BOOK_PLAN) {
    let n = 0;
    for (const subject of subjects) {
      if (n >= perGenre) break;
      const docs = (await discoverBooks({ subject }, cachedGet)).filter(goodBook);
      for (const b of docs) {
        if (n >= perGenre) break;
        if (pick(b, genresFromSubjects(b.subjects, genre))) n++;
      }
    }
    log(`  Books · ${genre.padEnd(10)} ${n} found`);
  }

  let indian = 0;
  for (const author of INDIAN_AUTHORS) {
    if (indian >= indianQuota) break;
    const docs = (await discoverBooks({ author, limit: 8 }, cachedGet)).filter(
      (b) => goodBook({ ...b, languages: [] }) && b.authors.some((a) => surname(a) === surname(author)),
    );
    let mine = 0;
    for (const b of docs) {
      if (mine >= 2 || indian >= indianQuota) break;
      const primary = SUBJECT_HINTS.find(([re]) => b.subjects.some((s) => re.test(s)))?.[1] || 'drama';
      if (pick(b, [...genresFromSubjects(b.subjects, primary).slice(0, 2), 'indian'])) {
        mine++;
        indian++;
      }
    }
  }
  log(`  Books · Indian authors ${indian} found`);

  // Descriptions (one request per book)
  let done = 0;
  for (const b of picked) {
    b.synopsis = await bookDescription(b.openLibraryId, cachedGet).catch(() => null);
    if (++done % 50 === 0) log(`  Books · descriptions ${done}/${picked.length}`);
  }
  return picked.slice(0, target);
}

const SHOW_TYPES = new Set(['Scripted', 'Animation', 'Documentary']);
const showScore = (s) => s.rating * 10 + s.weight * 0.3;

async function findSeries(lib, target) {
  if (!target) return [];
  const indianQuota = Math.min(45, Math.round(target * 0.16));
  const global = [];
  const indian = [];
  for (let page = 0; page < 600; page++) {
    const shows = await tvmazeIndexPage(page, cachedGet);
    if (!shows) break;
    for (const raw of shows) {
      const s = showToCandidate(raw);
      if (!SHOW_TYPES.has(s.showType) || !s.rating || !s.coverUrl || !s.synopsis) continue;
      if (s.tvmazeGenres.includes('Children') && s.tvmazeGenres.length === 1) continue;
      if (isIndianShow(s)) {
        if (s.rating >= 6.8 && s.weight >= 60) indian.push(s);
      } else if (s.rating >= 7.3 && s.weight >= 88) global.push(s);
    }
    if (page % 40 === 39) log(`  Series · scanned ${(page + 1) * 250} shows…`);
  }
  const chosen = [];
  const take = (list, n) => {
    for (const s of list.sort((a, b) => showScore(b) - showScore(a))) {
      if (n <= 0) break;
      if (lib.has(s)) continue;
      lib.add({ ...s, slug: '' });
      chosen.push(s);
      n--;
    }
  };
  take(indian, indianQuota);
  take(global, target - chosen.length);
  log(`  Series · ${chosen.length} chosen (${chosen.filter(isIndianShow).length} Indian)`);

  let done = 0;
  for (const s of chosen) {
    const creators = await tvmazeCreators(s.tvmazeId, cachedGet).catch(() => []);
    if (creators.length) s.creator = creators.slice(0, 2).join(' & ');
    s.creator ||= 'Unknown';
    const mapped = [...new Set(s.tvmazeGenres.map((g) => guessGenreFromNames([g], null)).filter(Boolean))];
    if (s.showType === 'Documentary' && !mapped.includes('documentary')) mapped.unshift('documentary');
    s.genres = (mapped.length ? mapped : ['drama']).slice(0, isIndianShow(s) ? 2 : 3);
    if (isIndianShow(s)) s.genres.push('indian');
    s.popularityRaw = s.weight * 10 + s.rating;
    if (++done % 50 === 0) log(`  Series · creators ${done}/${chosen.length}`);
  }
  return chosen;
}

async function findMovies(lib, target, { only = null, perGroup = null } = {}) {
  if (!target) return [];
  const key = process.env.OMDB_API_KEY;
  if (!key) {
    log('  Movies · skipped: add OMDB_API_KEY to your .env file to add movies.');
    return [];
  }
  const seeds = JSON.parse(
    readFileSync(fileURLToPath(new URL('../data/movie-seeds.json', import.meta.url)), 'utf8'),
  );
  const groups = Object.entries(seeds).filter(([k]) => !k.startsWith('_') && (!only || only.includes(k)));
  const taken = {};
  // Take from each genre in turn (Indian films twice per round) so any size gets a good mix.
  const queue = [];
  const cursors = Object.fromEntries(groups.map(([g]) => [g, 0]));
  for (let more = true; more;) {
    more = false;
    for (const [g, list] of groups)
      for (let k = 0; k < (g === 'indian' ? 2 : 1); k++)
        if (cursors[g] < list.length) {
          queue.push([g, ...list[cursors[g]++]]);
          more = true;
        }
  }

  const chosen = [];
  let looked = 0;
  for (const [group, title, year] of queue) {
    if (chosen.length >= target) break;
    if (perGroup && (taken[group] || 0) >= (perGroup[group] || 0)) continue;
    const probe = { type: 'MOVIE', title, year };
    if (lib.has(probe)) continue;
    let m;
    try {
      m = await cachedOmdbMovie(title, year, key);
      looked++;
    } catch (e) {
      if (/limit/i.test(e.message)) {
        log(
          `  Movies · OMDb's daily limit is used up after ${looked} lookups. Run this again tomorrow to add the rest.`,
        );
        break;
      }
      if (/invalid api key/i.test(e.message)) {
        log('  Movies · skipped: OMDb says the API key is invalid. Check OMDB_API_KEY in .env.');
        break;
      }
      log(`  Movies · ${title}: ${e.message}`);
      continue;
    }
    if (!m || !m.imdbRating || !m.coverUrl) continue;
    if (lib.has(m)) continue;
    const mapped = [...new Set(m.omdbGenres.map((g) => guessGenreFromNames([g], null)).filter(Boolean))];
    const groupGenre = group === 'indian' ? null : group;
    const genres = groupGenre ? [groupGenre, ...mapped.filter((g) => g !== groupGenre)] : mapped;
    m.genres = (genres.length ? genres : ['drama']).slice(0, 3);
    if (group === 'indian' || isIndianMovie(m)) m.genres = [...m.genres.slice(0, 2), 'indian'];
    m.rating = m.imdbRating;
    m.popularityRaw = m.votes;
    m.creator ||= 'Unknown';
    lib.add({ ...m, slug: '' });
    chosen.push(m);
    taken[group] = (taken[group] || 0) + 1;
    if (chosen.length % 50 === 0) log(`  Movies · ${chosen.length} found`);
  }
  log(`  Movies · ${chosen.length} found (${omdbUsed()} new OMDb lookups)`);
  return chosen;
}

// ───────────── --genres: every genre tab, evenly ─────────────

const BOOK_TABS = SECTIONS.books.genres.map(([g]) => g);
const SCREEN_TABS = SECTIONS.movies.genres.map(([g]) => g);

/**
 * How many titles each genre has now, by kind and (for films and series) side:
 * counts['comedy|MOVIE|bolly'], counts['comedy|MOVIE|holly'], counts['romance|BOOK|all'].
 */
async function sideCounts(pool) {
  const { rows } = await pool.query(`
    select g.slug, t.type::text as type,
      exists (select 1 from title_genres x join genres xg on xg.id = x.genre_id
              where x.title_id = t.id and xg.slug = 'indian') as desi,
      count(*)::int as n
    from title_genres tg join genres g on g.id = tg.genre_id join titles t on t.id = tg.title_id
    group by g.slug, t.type, desi`);
  const out = {};
  for (const r of rows) {
    const side = r.type === 'BOOK' ? 'all' : r.desi ? 'bolly' : 'holly';
    out[`${r.slug}|${r.type}|${side}`] = (out[`${r.slug}|${r.type}|${side}`] || 0) + r.n;
  }
  return out;
}

/** Keeps the running counts up to date as titles are picked, so one title fills every genre it has. */
function counter(counts) {
  const sideOf = (c, type) => (type === 'BOOK' ? 'all' : c.genres.includes('indian') ? 'bolly' : 'holly');
  return {
    need: (genre, type, side) => Math.max(0, PER_GENRE - (counts[`${genre}|${type}|${side}`] || 0)),
    add(c, type) {
      const side = sideOf(c, type);
      for (const g of c.genres) counts[`${g}|${type}|${side}`] = (counts[`${g}|${type}|${side}`] || 0) + 1;
    },
  };
}

async function fillBooks(lib, count) {
  const picked = [];
  const take = (c) => {
    if (lib.has(c)) return false;
    lib.add({ ...c, slug: '' });
    count.add(c, 'BOOK');
    picked.push(c);
    return true;
  };
  for (const genre of BOOK_TABS) {
    if (genre === 'indian') continue;
    const plan = BOOK_SUBJECTS[genre];
    if (!plan) continue;
    let got = 0;
    for (const subject of plan.subjects)
      for (let page = 1; page <= 3 && count.need(genre, 'BOOK', 'all') > 0; page++) {
        const docs = (await discoverBooks({ subject, page }, cachedGet)).filter(goodBook);
        if (!docs.length) break;
        for (const b of docs) {
          if (count.need(genre, 'BOOK', 'all') <= 0) break;
          const genres = [
            ...new Set([
              genre,
              ...(plan.parent ? [plan.parent] : []),
              ...genresFromSubjects(b.subjects, genre),
            ]),
          ].slice(0, 3);
          if (take({ ...b, genres })) got++;
        }
      }
    log(`  Books · ${genre.padEnd(22)} +${got}`);
  }
  // Indian Writing: books by Indian authors (two each at most)
  let indian = 0;
  for (const author of INDIAN_AUTHORS) {
    if (count.need('indian', 'BOOK', 'all') <= 0) break;
    const docs = (await discoverBooks({ author, limit: 8 }, cachedGet)).filter(
      (b) => goodBook({ ...b, languages: [] }) && b.authors.some((a) => surname(a) === surname(author)),
    );
    let mine = 0;
    for (const b of docs) {
      if (mine >= 2 || count.need('indian', 'BOOK', 'all') <= 0) break;
      const primary = SUBJECT_HINTS.find(([re]) => b.subjects.some((x) => re.test(x)))?.[1] || 'drama';
      if (take({ ...b, genres: ['indian', ...genresFromSubjects(b.subjects, primary).slice(0, 2)] })) {
        mine++;
        indian++;
      }
    }
  }
  log(`  Books · ${'indian'.padEnd(22)} +${indian}`);
  let done = 0;
  for (const b of picked) {
    b.synopsis = await bookDescription(b.openLibraryId, cachedGet).catch(() => null);
    if (++done % 50 === 0) log(`  Books · descriptions ${done}/${picked.length}`);
  }
  return picked;
}

async function fillSeries(lib, count, indianIds) {
  const pools = {}; // 'comedy|bolly' → shows
  for (let page = 0; page < 600; page++) {
    const shows = await tvmazeIndexPage(page, cachedGet);
    if (!shows) break;
    for (const raw of shows) {
      const s = showToCandidate(raw);
      const desi = isIndianShow(s);
      if (desi) indianIds.add(String(s.tvmazeId)); // to mark Indian series already in the library
      if (!SHOW_TYPES.has(s.showType) || !s.rating || !s.coverUrl || !s.synopsis) continue;
      if (s.tvmazeGenres.includes('Children') && s.tvmazeGenres.length === 1) continue;
      const good = desi ? s.rating >= 6.5 && s.weight >= 40 : s.rating >= 7.0 && s.weight >= 70;
      if (!good) continue;
      for (const g of showGenres(s)) (pools[`${g}|${desi ? 'bolly' : 'holly'}`] ||= []).push(s);
    }
    if (page % 40 === 39) log(`  Series · scanned ${(page + 1) * 250} shows…`);
  }
  const chosen = [];
  for (const side of ['holly', 'bolly'])
    for (const genre of SCREEN_TABS) {
      const list = (pools[`${genre}|${side}`] || []).sort((a, b) => showScore(b) - showScore(a));
      let got = 0;
      for (const s of list) {
        if (count.need(genre, 'SERIES', side) <= 0) break;
        if (lib.has(s)) continue;
        const desi = side === 'bolly';
        s.genres = [...new Set([genre, ...showGenres(s)])].slice(0, desi ? 2 : 3);
        if (desi) s.genres.push('indian');
        lib.add({ ...s, slug: '' });
        count.add(s, 'SERIES');
        chosen.push(s);
        got++;
      }
      if (got) log(`  Series · ${(side === 'bolly' ? 'Bollywood ' : 'Hollywood ') + genre} +${got}`);
    }
  let done = 0;
  for (const s of chosen) {
    const creators = await tvmazeCreators(s.tvmazeId, cachedGet).catch(() => []);
    s.creator = creators.length ? creators.slice(0, 2).join(' & ') : 'Unknown';
    s.popularityRaw = s.weight * 10 + s.rating;
    if (++done % 50 === 0) log(`  Series · creators ${done}/${chosen.length}`);
  }
  return chosen;
}

const readSeeds = (file) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../data/${file}`, import.meta.url)), 'utf8'));

async function fillMovies(lib, count) {
  const key = process.env.OMDB_API_KEY;
  if (!key) {
    log('  Movies · skipped: add OMDB_API_KEY to your .env file to add movies.');
    return [];
  }
  const holly = readSeeds('movie-seeds.json');
  const bolly = readSeeds('bollywood-seeds.json');
  // One list per genre and side; take one film from each in turn until each side is full.
  const lanes = [];
  for (const genre of SCREEN_TABS) {
    if (Array.isArray(holly[genre])) lanes.push({ genre, side: 'holly', list: holly[genre], i: 0 });
    if (Array.isArray(bolly[genre])) lanes.push({ genre, side: 'bolly', list: bolly[genre], i: 0 });
  }
  const chosen = [];
  let stop = false;
  for (let active = true; active && !stop;) {
    active = false;
    for (const lane of lanes) {
      if (stop) break;
      if (count.need(lane.genre, 'MOVIE', lane.side) <= 0 || lane.i >= lane.list.length) continue;
      active = true;
      const [title, year] = lane.list[lane.i++];
      if (lib.has({ type: 'MOVIE', title, year })) continue;
      let m;
      try {
        m = await cachedOmdbMovie(title, year, key);
      } catch (e) {
        if (/limit/i.test(e.message)) {
          log(`  Movies · OMDb's daily limit is used up. Run this again tomorrow to add the rest.`);
          stop = true;
        } else if (/invalid api key/i.test(e.message)) {
          log('  Movies · skipped: OMDb says the API key is invalid. Check OMDB_API_KEY in .env.');
          stop = true;
        } else log(`  Movies · ${title}: ${e.message}`);
        continue;
      }
      if (!m || !m.imdbRating || !m.coverUrl || lib.has(m)) continue;
      const desi = isIndianMovie(m);
      // A Bollywood list entry that turns out not to be Indian is a different film with the same name.
      if (lane.side === 'bolly' && !desi) continue;
      const mapped = [...new Set(m.omdbGenres.map((g) => guessGenreFromNames([g], null)).filter(Boolean))];
      m.genres = [lane.genre, ...mapped.filter((g) => g !== lane.genre)].slice(0, desi ? 2 : 3);
      if (desi) m.genres.push('indian');
      m.rating = m.imdbRating;
      m.popularityRaw = m.votes;
      m.creator ||= 'Unknown';
      lib.add({ ...m, slug: '' });
      count.add(m, 'MOVIE');
      chosen.push(m);
      if (chosen.length % 25 === 0) log(`  Movies · ${chosen.length} found`);
    }
  }
  log(`  Movies · ${chosen.length} found (${omdbUsed()} new OMDb lookups)`);
  return chosen;
}

async function growGenres(db, lib) {
  const counts = await sideCounts(pool);
  const count = counter(counts);
  log(
    `Filling every genre up to about ${PER_GENRE} titles of each kind (Hollywood and Bollywood separately on Movies & Series).\n`,
  );
  const books = await fillBooks(lib, count);
  const savedBooks = await save(db, lib, books, 'BOOK');
  const indianIds = new Set();
  const series = await fillSeries(lib, count, indianIds);
  const savedSeries = await save(db, lib, series, 'SERIES');
  // Indian series that were already in the library (TVmaze knows their country and language)
  if (!DRY && indianIds.size) {
    const { rowCount } = await pool.query(
      `insert into title_genres (title_id, genre_id, is_primary)
       select t.id, g.id, false from titles t, genres g
       where g.slug = 'indian' and t.type = 'SERIES' and t.tvmaze_id = any($1::int[])
       on conflict do nothing`,
      [[...indianIds].map(Number)],
    );
    if (rowCount) log(`  Series · marked ${rowCount} series already in the library as Indian`);
  }
  const movies = await fillMovies(lib, count);
  const savedMovies = await save(db, lib, movies, 'MOVIE');

  // What's still short (the sources ran out, or OMDb's daily limit)
  const short = [];
  for (const g of BOOK_TABS) if (count.need(g, 'BOOK', 'all')) short.push(`Books ${g}`);
  for (const side of ['holly', 'bolly'])
    for (const g of SCREEN_TABS)
      for (const type of ['MOVIE', 'SERIES'])
        if (count.need(g, type, side) > PER_GENRE / 2)
          short.push(
            `${side === 'bolly' ? 'Bollywood' : 'Hollywood'} ${g} ${type === 'MOVIE' ? 'movies' : 'series'}`,
          );
  return { savedBooks, savedSeries, savedMovies, short };
}

// ───────────── Saving ─────────────

/** Ranks new titles of one kind 0–240 by popularity, so the best can sit among the starter titles. */
function popularityScores(list, raw) {
  const sorted = [...list].sort((a, b) => raw(a) - raw(b));
  const out = new Map();
  sorted.forEach((t, i) => out.set(t, Math.round((240 * (i + 1)) / sorted.length)));
  return out;
}

async function save(db, lib, items, type) {
  if (!items.length) return 0;
  const genreRows = await db.select().from(schema.genres);
  const genreId = Object.fromEntries(genreRows.map((g) => [g.slug, g.id]));
  const pop = popularityScores(items, (t) => t.popularityRaw ?? t.readers ?? 0);
  let added = 0;
  for (let i = 0; i < items.length; i += 50) {
    const batch = items.slice(i, i + 50);
    const rows = batch.map((c) => ({
      sourceKey: c.sourceKey,
      slug: lib.slugFor(c.title, type),
      type,
      title: c.title.slice(0, 200),
      creator: String(c.creator || 'Unknown').slice(0, 200),
      year: c.year || null,
      synopsis: c.synopsis || null,
      coverUrl: c.coverUrl || null,
      isbn: c.isbn ? String(c.isbn).slice(0, 20) : null,
      openLibraryId: c.openLibraryId || null,
      imdbId: c.imdbId || null,
      tvmazeId: c.tvmazeId || null,
      imdbRating: c.imdbRating ?? null,
      baseRating: c.rating,
      popularity: pop.get(c),
      metadataSyncedAt: new Date(),
      ...designFor(c.title, c.genres[0]),
    }));
    if (DRY) {
      added += rows.length;
      continue;
    }
    const inserted = await db
      .insert(schema.titles)
      .values(rows)
      .onConflictDoNothing()
      .returning({ id: schema.titles.id, sourceKey: schema.titles.sourceKey });
    const idBySource = new Map(inserted.map((r) => [r.sourceKey, r.id]));
    const links = batch.flatMap((c) =>
      idBySource.has(c.sourceKey)
        ? c.genres
            .filter((g) => genreId[g])
            .map((g, k) => ({
              titleId: idBySource.get(c.sourceKey),
              genreId: genreId[g],
              isPrimary: k === 0,
            }))
        : [],
    );
    if (links.length) await db.insert(schema.titleGenres).values(links).onConflictDoNothing();
    added += inserted.length;
  }
  return added;
}

// Same matching as the starter catalog: a book and a screen title with the same name, book first.
const pairKey = (s) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/&| and /g, ' ')
    .replace(/^the /, '')
    .replace(/[^a-z0-9]/g, '');

async function linkAdaptations(db) {
  const all = await db
    .select({
      id: schema.titles.id,
      type: schema.titles.type,
      title: schema.titles.title,
      year: schema.titles.year,
    })
    .from(schema.titles);
  const linked = await db.select().from(schema.titleLinks);
  const hasLink = new Set(linked.flatMap((l) => [l.sourceId, l.adaptationId]));
  const screens = new Map();
  for (const t of all)
    if (t.type !== 'BOOK' && !hasLink.has(t.id)) {
      const k = pairKey(t.title);
      if (k.length >= 4 && !screens.has(k)) screens.set(k, t);
    }
  const pairs = [];
  for (const b of all) {
    if (b.type !== 'BOOK' || hasLink.has(b.id)) continue;
    const s = screens.get(pairKey(b.title));
    if (s && b.year && s.year && b.year < s.year) pairs.push({ sourceId: b.id, adaptationId: s.id });
  }
  if (pairs.length && !DRY) await db.insert(schema.titleLinks).values(pairs).onConflictDoNothing();
  return pairs.length;
}

// ───────────── Run ─────────────

const pool = new pg.Pool(poolConfig());
pool.on('error', () => {});
const db = drizzle(pool, { schema });
const started = Date.now();
try {
  log(
    GENRES_MODE
      ? `\nGrowing every genre${DRY ? ' (dry run: nothing is saved)' : ''}.`
      : `\nGrowing the library${DRY ? ' (dry run: nothing is saved)' : ''}: up to ${TARGET.books} books, ${TARGET.movies} movies, ${TARGET.series} series.`,
  );
  log('This takes a while the first time (downloads are kept, so later runs are quick).\n');
  const rows = await db
    .select({
      slug: schema.titles.slug,
      type: schema.titles.type,
      title: schema.titles.title,
      creator: schema.titles.creator,
      year: schema.titles.year,
      sourceKey: schema.titles.sourceKey,
      imdbId: schema.titles.imdbId,
      tvmazeId: schema.titles.tvmazeId,
      openLibraryId: schema.titles.openLibraryId,
    })
    .from(schema.titles);
  const lib = new Library(rows);
  log(`Your library has ${rows.length} titles now.`);

  if (GENRES_MODE) {
    const { savedBooks, savedSeries, savedMovies, short } = await growGenres(db, lib);
    const pairs = await linkAdaptations(db);
    const { added: tagged } = DRY ? { added: 0 } : await tagNewGenres(pool, { log: () => {} });
    log(
      `\n✔ ${DRY ? 'Would add' : 'Added'} ${savedBooks} books, ${savedMovies} movies and ${savedSeries} series across the genres` +
        ` (${pairs} new book ↔ screen pairs).`,
    );
    if (tagged) log(`✔ Tagged ${tagged} more title${tagged === 1 ? '' : 's'} with the newer genres.`);
    if (short.length)
      log(
        `\n• Still under half full (the sources have no more, or OMDb's daily limit ran out): ${short.join(', ')}.`,
      );
    if (!DRY) log('✔ Restart the site (or wait 5 minutes) to see them.');
    process.exitCode = 0;
  } else {
    // Titles added from these sources before (by this command or the admin import) count towards the totals.
    const grown = {
      books: rows.filter((r) => r.sourceKey?.startsWith('ol:')).length,
      series: rows.filter((r) => r.sourceKey?.startsWith('tvmaze:')).length,
      movies: rows.filter((r) => r.type === 'MOVIE' && r.sourceKey?.startsWith('imdb:')).length,
    };
    if (!MORE)
      for (const k of Object.keys(TARGET)) {
        const left = Math.max(0, TARGET[k] - grown[k]);
        if (grown[k] && TARGET[k]) log(`  ${k}: ${grown[k]} added before, ${left} to go`);
        TARGET[k] = left;
      }
    log('');
    if (!TARGET.books && !TARGET.movies && !TARGET.series) {
      log(
        '✔ Nothing to add: the library has already grown by these amounts. Use --more to add another batch.',
      );
      process.exit(0);
    }

    const books = await findBooks(lib, TARGET.books);
    const savedBooks = await save(db, lib, books, 'BOOK');
    const series = await findSeries(lib, TARGET.series);
    const savedSeries = await save(db, lib, series, 'SERIES');
    const movies = await findMovies(lib, TARGET.movies);
    const savedMovies = await save(db, lib, movies, 'MOVIE');
    const pairs = await linkAdaptations(db);
    // New titles also get the newer genres (Young Adult, Gore, Superhero…) where they fit.
    const { added: tagged } = DRY ? { added: 0 } : await tagNewGenres(pool, { log: () => {} });

    const total = await db.$count(schema.titles);
    const mins = Math.max(1, Math.round((Date.now() - started) / 60000));
    log(
      `\n✔ ${DRY ? 'Would add' : 'Added'} ${savedBooks} books, ${savedMovies} movies and ${savedSeries} series` +
        ` (${pairs} new book ↔ screen pairs) in about ${mins} min.`,
    );
    if (tagged) log(`✔ Tagged ${tagged} title${tagged === 1 ? '' : 's'} with the newer genres.`);
    if (!DRY) log(`✔ The library now has ${total} titles. Restart the site (or wait 5 minutes) to see them.`);
  }
} catch (e) {
  log(`\n✖ ${e.message}`);
  log('Nothing that was already saved is lost. Fix the problem above and run the command again to carry on.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
