// Downloads for the library commands (catalog:grow, catalog:sort), kept on disk in data/.grow-cache
// so a second run is quick and doesn't use up free daily limits again.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { omdbMovie, omdbById } from '../lib/metadata-sources.js';
import { guessGenreFromNames } from '../lib/cover-palette.js';

export const FAST = process.env.GROW_NO_DELAY === '1'; // tests
export const CACHE = fileURLToPath(new URL('../data/.grow-cache/', import.meta.url));
mkdirSync(CACHE, { recursive: true });

const UA = 'ThePlotAndPlaylist/1.0 (library growth; contact via site)';
const PACE = { 'openlibrary.org': 350, 'api.tvmaze.com': 550 };
const lastHit = {};
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileFor = (key) => `${CACHE}${createHash('sha1').update(key).digest('hex')}.json`;

/** GET a JSON url, politely paced per site, retried, and cached on disk (404 → null). */
export async function cachedGet(url) {
  const file = fileFor(url);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).body;
  const host = new URL(url).host;
  for (let attempt = 1; ; attempt++) {
    const wait = FAST ? 0 : (lastHit[host] || 0) + (PACE[host] ?? 300) - Date.now();
    if (wait > 0) await sleep(wait);
    lastHit[host] = Date.now();
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(3000 * attempt);
      continue;
    }
    if (res.status === 404) {
      writeFileSync(file, JSON.stringify({ body: null }));
      return null;
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep(FAST ? 10 : 5000 * attempt);
      continue;
    }
    if (!res.ok) throw new Error(`${host} responded ${res.status}`);
    const body = await res.json();
    writeFileSync(file, JSON.stringify({ body }));
    return body;
  }
}

// OMDb answers are cached too (the free key allows 1,000 lookups a day). The key is never stored.
let omdbLookups = 0;
export const omdbUsed = () => omdbLookups;

async function omdbCached(cacheKey, fetcher) {
  const file = fileFor(cacheKey);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).body;
  const body = await fetcher(); // throws on "Request limit reached!" etc. (not cached)
  omdbLookups++;
  if (!FAST) await sleep(120);
  writeFileSync(file, JSON.stringify({ body }));
  return body;
}

/** A film by title and year (null if OMDb doesn't know it). */
export const cachedOmdbMovie = (title, year, key) =>
  omdbCached(`omdb:t:${title}|${year || ''}`, () => omdbMovie(title, year, key));

/** A film or series by IMDb id. */
export const cachedOmdbById = (imdbId, key) => omdbCached(`omdb:i:${imdbId}`, () => omdbById(imdbId, key));

// ───────────── Is it Indian? ─────────────

export const INDIAN_LANGS = new Set([
  'Hindi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Bengali',
  'Marathi',
  'Kannada',
  'Punjabi',
  'Gujarati',
  'Odia',
  'Assamese',
]);
const firstOf = (s) =>
  String(s || '')
    .split(',')[0]
    .trim();

/**
 * A film is Indian (Bollywood side) when OMDb lists India as its first country, or an Indian
 * language as its first language. ("India" further down the list is usually just a filming
 * location or a co-producer, as with Life of Pi.)
 */
export const isIndianMovie = (m) =>
  Boolean(m) && (firstOf(m.country) === 'India' || INDIAN_LANGS.has(firstOf(m.language)));

/** A series is Indian when TVmaze says its country is India or its language is an Indian one. */
export const isIndianShow = (s) => s.country === 'IN' || INDIAN_LANGS.has(s.language);

// ───────────── Genres from the sources ─────────────

// Words in Open Library subjects that suggest extra genres for a book
export const SUBJECT_HINTS = [
  [/romance|love stories/i, 'romance'],
  [/thriller|suspense/i, 'thriller'],
  [/horror|ghost|supernatural/i, 'horror'],
  [/detective|mystery|crime/i, 'mystery'],
  [/fantasy|magic|dragons/i, 'fantasy'],
  [/science fiction|dystopia/i, 'scifi'],
  [/humou?r|satire|comic (novels|fiction)/i, 'comedy'],
  [/young adult|juvenile fiction|teen/i, 'young-adult'],
  [/graphic novels?|comic books|manga/i, 'graphic-novels'],
  [/self-help|personal development|self-actualization/i, 'self-help'],
  [/biography|history|memoir|self-help|essays/i, 'nonfiction'],
  [/classic/i, 'classics'],
];

/** Our genres for a TVmaze show. */
export function showGenres(s) {
  const mapped = [...new Set(s.tvmazeGenres.map((g) => guessGenreFromNames([g], null)).filter(Boolean))];
  if (s.showType === 'Documentary' && !mapped.includes('documentary')) mapped.unshift('documentary');
  if (s.showType === 'Animation' && !mapped.includes('animation')) mapped.push('animation');
  return mapped.length ? mapped : ['drama'];
}

/** Our genres for an OMDb film or series. */
export const omdbGenresToOurs = (names = []) => [
  ...new Set(names.map((g) => guessGenreFromNames([g], null)).filter(Boolean)),
];
