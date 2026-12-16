// Looks up covers and details:
//   Books   → Open Library (no key)
//   Series  → TVmaze (no key), or TMDB if a TMDB key is set
//   Movies  → OMDb (free email key, includes IMDb ratings), or TMDB if a TMDB key is set
// Plain fetch calls with no framework imports, so both the app and command-line scripts can use it.
// Base URLs can be overridden with environment variables (used by tests).

const OL = process.env.OL_BASE || 'https://openlibrary.org';
const OL_COVERS = process.env.OL_COVERS || 'https://covers.openlibrary.org';
const TMDB = process.env.TMDB_API || 'https://api.themoviedb.org/3';
const TMDB_IMG = process.env.TMDB_IMG || 'https://image.tmdb.org/t/p';
const OMDB = process.env.OMDB_API || 'https://www.omdbapi.com';
const TVMAZE = process.env.TVMAZE_API || 'https://api.tvmaze.com';
const UA = 'ThePlotAndPlaylist/1.0 (catalog sync)';

const clean = (t) => t.replace(/\s*\((Film|Series|\d{4})\)\s*$/, '').trim();
const yearOf = (d) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : null);
const trimText = (s, n = 2000) => (s ? String(s).replace(/\s+/g, ' ').trim().slice(0, n) : null);
const stripHtml = (s) => trimText(s ? String(s).replace(/<[^>]*>/g, ' ') : null);
const na = (v) => (v && v !== 'N/A' ? v : null);

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return res.json();
}

export const olCover = (coverId, size = 'L') => `${OL_COVERS}/b/id/${coverId}-${size}.jpg`;
export const tmdbPoster = (path, size = 'w500') => `${TMDB_IMG}/${size}${path}`;

// ───────────── Open Library (books) ─────────────

function olDocToCandidate(d) {
  return {
    source: 'openlibrary',
    sourceKey: `ol:${String(d.key).replace('/works/', '')}`,
    type: 'BOOK',
    title: d.title,
    creator: (d.author_name || ['Unknown author']).slice(0, 2).join(' & '),
    year: d.first_publish_year || null,
    coverUrl: d.cover_i ? olCover(d.cover_i) : null,
    openLibraryId: String(d.key).replace('/works/', ''),
    isbn: d.isbn?.[0] || null,
  };
}

async function olDescription(workId) {
  const w = await getJson(`${OL}/works/${workId}.json`);
  const d = w?.description;
  return (
    trimText(typeof d === 'string' ? d : d?.value)?.replace(/\s*\(?\[source\]\[\d+\]\)?.*$/i, '') || null
  );
}

/** Search Open Library for books (admin import). */
export async function searchBooks(q, limit = 10) {
  const p = new URLSearchParams({
    q,
    limit: String(limit),
    fields: 'key,title,author_name,first_publish_year,cover_i,isbn',
  });
  const d = await getJson(`${OL}/search.json?${p}`);
  return (d?.docs || []).map(olDocToCandidate);
}

/** One book by ISBN, with description. */
export async function bookByIsbn(isbn) {
  const digits = String(isbn).replace(/[^0-9Xx]/g, '');
  const p = new URLSearchParams({
    q: `isbn:${digits}`,
    limit: '1',
    fields: 'key,title,author_name,first_publish_year,cover_i,isbn',
  });
  const d = await getJson(`${OL}/search.json?${p}`);
  const doc = d?.docs?.[0];
  if (!doc) return null;
  const c = olDocToCandidate(doc);
  return { ...c, isbn: digits, synopsis: await olDescription(c.openLibraryId).catch(() => null) };
}

/** Best match for an existing book: cover, year, description and ids. */
export async function lookupBook({ title, creator, openLibraryId }) {
  let workId = openLibraryId;
  let found = {};
  if (!workId) {
    const p = new URLSearchParams({
      title: clean(title),
      author: creator.split(/ & |, /)[0],
      limit: '5',
      fields: 'key,title,author_name,first_publish_year,cover_i,isbn',
    });
    const d = await getJson(`${OL}/search.json?${p}`);
    const doc = (d?.docs || []).find((x) => x.cover_i) || d?.docs?.[0];
    if (!doc) return null;
    found = olDocToCandidate(doc);
    workId = found.openLibraryId;
  }
  const synopsis = await olDescription(workId).catch(() => null);
  return {
    coverUrl: found.coverUrl || null,
    year: found.year || null,
    openLibraryId: workId,
    isbn: found.isbn || null,
    synopsis,
  };
}

// ───────────── TMDB (movies & series) ─────────────

function tmdbAuth(apiKey) {
  // A v4 "Read Access Token" is long; a v3 "API Key" is 32 characters.
  return apiKey.length > 60
    ? { headers: { Authorization: `Bearer ${apiKey}` }, param: {} }
    : { headers: {}, param: { api_key: apiKey } };
}

function tmdbToCandidate(r, kind) {
  return {
    source: 'tmdb',
    sourceKey: `tmdb:${kind}:${r.id}`,
    type: kind === 'tv' ? 'SERIES' : 'MOVIE',
    title: r.title || r.name,
    creator: '',
    year: yearOf(r.release_date || r.first_air_date),
    coverUrl: r.poster_path ? tmdbPoster(r.poster_path) : null,
    synopsis: trimText(r.overview),
    tmdbId: r.id,
    tmdbGenres: r.genre_ids || (r.genres || []).map((g) => g.id),
  };
}

async function tmdbGet(path, params, apiKey) {
  const auth = tmdbAuth(apiKey);
  const p = new URLSearchParams({ ...params, ...auth.param });
  return getJson(`${TMDB}${path}?${p}`, auth.headers);
}

/** Director (movies) or creator/network (series) from TMDB credits. */
async function tmdbCreator(kind, id, apiKey) {
  if (kind === 'tv') {
    const d = await tmdbGet(`/tv/${id}`, {}, apiKey);
    return (
      d?.created_by
        ?.map((c) => c.name)
        .slice(0, 2)
        .join(' & ') ||
      d?.networks?.[0]?.name ||
      ''
    );
  }
  const c = await tmdbGet(`/movie/${id}/credits`, {}, apiKey);
  return (c?.crew || [])
    .filter((p) => p.job === 'Director')
    .map((p) => p.name)
    .slice(0, 2)
    .join(' & ');
}

/** Search TMDB (admin import). kind: 'movie' | 'tv' */
export async function searchTmdb(q, kind, apiKey) {
  if (!apiKey) throw new Error('Add TMDB_API_KEY to your .env file to search movies and series.');
  const d = await tmdbGet(`/search/${kind}`, { query: q, include_adult: 'false' }, apiKey);
  return (d?.results || []).slice(0, 10).map((r) => tmdbToCandidate(r, kind));
}

/** Full details for one TMDB result, including director/creator. */
export async function screenDetails(kind, id, apiKey) {
  const d = await tmdbGet(`/${kind}/${id}`, {}, apiKey);
  if (!d) return null;
  return {
    ...tmdbToCandidate(d, kind),
    creator: (await tmdbCreator(kind, id, apiKey).catch(() => '')) || 'Unknown',
  };
}

/** TMDB match for an existing movie/series: poster, overview, year and TMDB id. */
export async function lookupTmdb({ title, type, year, tmdbId }, apiKey) {
  if (!apiKey) return null;
  const kind = type === 'SERIES' ? 'tv' : 'movie';
  let r;
  if (tmdbId) r = await tmdbGet(`/${kind}/${tmdbId}`, {}, apiKey);
  else {
    const params = { query: clean(title), include_adult: 'false' };
    if (year) params[kind === 'tv' ? 'first_air_date_year' : 'primary_release_year'] = String(year);
    const d = await tmdbGet(`/search/${kind}`, params, apiKey);
    r = (d?.results || []).find((x) => x.poster_path) || d?.results?.[0];
  }
  if (!r) return null;
  const c = tmdbToCandidate(r, kind);
  return { coverUrl: c.coverUrl, synopsis: c.synopsis, year: c.year, tmdbId: c.tmdbId };
}

// ───────────── OMDb (movies; IMDb ids and ratings) ─────────────

async function omdbGet(params, apiKey) {
  const p = new URLSearchParams({ ...params, apikey: apiKey });
  const res = await fetch(`${OMDB}/?${p}`, { headers: { 'User-Agent': UA } });
  const d = await res.json().catch(() => null);
  if (d?.Response === 'False') {
    if (/not found/i.test(d.Error)) return null;
    throw new Error(`OMDb: ${d.Error}`); // e.g. "Invalid API key!", "Request limit reached!"
  }
  if (!res.ok || !d) throw new Error(`OMDb responded ${res.status}`);
  return d;
}

/** OMDb posters come at 300px wide; ask for a sharper version. */
const bigPoster = (url) => (url ? url.replace(/_SX\d+(\.jpg)$/i, '_SX600$1') : null);

function omdbToCandidate(d) {
  const kind = d.Type === 'series' ? 'SERIES' : 'MOVIE';
  return {
    source: 'omdb',
    sourceKey: `imdb:${d.imdbID}`,
    type: kind,
    title: d.Title,
    creator: na(d.Director) || na(d.Writer)?.split(',')[0] || '',
    year: yearOf(d.Year),
    coverUrl: bigPoster(na(d.Poster)),
    synopsis: trimText(na(d.Plot)),
    imdbId: d.imdbID,
    imdbRating: na(d.imdbRating) ? Number(d.imdbRating) : null,
    omdbGenres: (na(d.Genre) || '').split(', ').filter(Boolean),
    country: na(d.Country) || '',
    language: na(d.Language) || '',
  };
}

/** Full OMDb record by IMDb id (plot, director, rating). */
export async function omdbById(imdbId, apiKey) {
  const d = await omdbGet({ i: imdbId, plot: 'full' }, apiKey);
  return d ? omdbToCandidate(d) : null;
}

/** OMDb match for an existing movie (or series, as a fallback). */
export async function lookupOmdb({ title, type, year, imdbId }, apiKey) {
  if (!apiKey) return null;
  if (imdbId) return omdbById(imdbId, apiKey);
  const kind = type === 'SERIES' ? 'series' : 'movie';
  let d = await omdbGet(
    { t: clean(title), type: kind, plot: 'full', ...(year ? { y: String(year) } : {}) },
    apiKey,
  );
  if (!d && year) d = await omdbGet({ t: clean(title), type: kind, plot: 'full' }, apiKey);
  return d ? omdbToCandidate(d) : null;
}

/** Search OMDb (admin import). Results are short; details are fetched on import. */
export async function searchOmdb(q, kind, apiKey) {
  if (!apiKey) throw new Error('Add OMDB_API_KEY to your .env file to search movies.');
  const d = await omdbGet({ s: q, type: kind === 'tv' ? 'series' : 'movie' }, apiKey);
  return (d?.Search || []).slice(0, 10).map((r) => omdbToCandidate({ ...r, Plot: null, Director: null }));
}

// ───────────── TVmaze (series, no key) ─────────────

function tvmazeToCandidate(show) {
  const creators = (show._embedded?.crew || [])
    .filter((c) => /creator/i.test(c.type))
    .map((c) => c.person?.name);
  return {
    source: 'tvmaze',
    sourceKey: `tvmaze:${show.id}`,
    type: 'SERIES',
    title: show.name,
    creator: creators.slice(0, 2).join(' & ') || show.network?.name || show.webChannel?.name || '',
    year: yearOf(show.premiered),
    coverUrl: show.image?.original || show.image?.medium || null,
    synopsis: stripHtml(show.summary),
    tvmazeId: show.id,
    imdbId: show.externals?.imdb || null,
    tvmazeGenres: show.genres || [],
  };
}

/** TVmaze match for an existing series; prefers the show that premiered in `year`. */
export async function lookupTvmaze({ title, year, tvmazeId }) {
  let show;
  if (tvmazeId) show = await getJson(`${TVMAZE}/shows/${tvmazeId}`);
  else {
    const hits = (await getJson(`${TVMAZE}/search/shows?q=${encodeURIComponent(clean(title))}`)) || [];
    const shows = hits.map((h) => h.show);
    show = (year && shows.find((x) => yearOf(x.premiered) === Number(year))) || shows[0];
  }
  return show ? tvmazeToCandidate(show) : null;
}

/** Search TVmaze (admin import). */
export async function searchTvmaze(q) {
  const hits = (await getJson(`${TVMAZE}/search/shows?q=${encodeURIComponent(q)}`)) || [];
  return hits.slice(0, 10).map((h) => tvmazeToCandidate(h.show));
}

/** One TVmaze show with its creators (used when importing). */
export async function tvmazeById(id) {
  const show = await getJson(`${TVMAZE}/shows/${id}?embed=crew`);
  return show ? tvmazeToCandidate(show) : null;
}

// ───────────── Choosing a source ─────────────

/** Which services can be used with the keys provided. */
export function screenSources(keys = {}) {
  return {
    movies: keys.tmdb ? 'TMDB' : keys.omdb ? 'OMDb' : null,
    series: keys.tmdb ? 'TMDB' : 'TVmaze',
  };
}

/**
 * Best match for an existing movie or series, using whichever services are available:
 * TMDB if a key is set; otherwise OMDb for movies and TVmaze for series.
 * When an OMDb key is set, the IMDb rating is added too.
 */
export async function lookupScreen(t, keys = {}) {
  let found = null;
  if (keys.tmdb) found = await lookupTmdb(t, keys.tmdb);
  else if (t.type === 'SERIES') {
    found = await lookupTvmaze(t);
    if (!found && keys.omdb) found = await lookupOmdb(t, keys.omdb);
  } else if (keys.omdb) found = await lookupOmdb(t, keys.omdb);
  if (!found) return null;

  // Add the IMDb rating (and id) from OMDb when we can
  if (keys.omdb && found.imdbRating == null) {
    const imdbId = found.imdbId || t.imdbId;
    const o = imdbId ? await omdbById(imdbId, keys.omdb).catch(() => null) : null;
    if (o)
      found = {
        ...found,
        imdbId: o.imdbId,
        imdbRating: o.imdbRating,
        coverUrl: found.coverUrl || o.coverUrl,
      };
  }
  return found;
}

// ───────────── Discovery (used by `npm run catalog:grow`) ─────────────

const BOOK_FIELDS =
  'key,title,author_name,first_publish_year,cover_i,ratings_average,ratings_count,readinglog_count,language,subject,isbn';

/** Popular books for a subject or an author on Open Library, most-read first. */
export async function discoverBooks({ subject, author, limit = 100, page = 1 }, get = getJson) {
  const p = new URLSearchParams({ sort: 'readinglog', limit: String(limit), fields: BOOK_FIELDS });
  if (page > 1) p.set('page', String(page));
  if (subject) p.set('subject', subject);
  if (author) p.set('author', author);
  const d = await get(`${OL}/search.json?${p}`);
  return (d?.docs || []).map((doc) => ({
    ...olDocToCandidate(doc),
    rating:
      doc.ratings_count >= 3 && doc.ratings_average ? Math.round(doc.ratings_average * 100) / 100 : null,
    ratingsCount: doc.ratings_count || 0,
    readers: doc.readinglog_count || 0,
    languages: doc.language || [],
    subjects: (doc.subject || []).slice(0, 40),
    hasCover: Boolean(doc.cover_i),
    authors: doc.author_name || [],
  }));
}

/** A book's description from Open Library (null if none). */
export const bookDescription = (workId, get = getJson) =>
  get(`${OL}/works/${workId}.json`).then((w) => {
    const d = w?.description;
    return (
      trimText(typeof d === 'string' ? d : d?.value)?.replace(/\s*\(?\[source\]\[\d+\]\)?.*$/i, '') || null
    );
  });

/** One page (250 shows) of TVmaze's full show list; null after the last page. */
export const tvmazeIndexPage = (page, get = getJson) => get(`${TVMAZE}/shows?page=${page}`);

/** A show's creators on TVmaze. */
export async function tvmazeCreators(id, get = getJson) {
  const crew = (await get(`${TVMAZE}/shows/${id}/crew`)) || [];
  return [...new Set(crew.filter((c) => /creator/i.test(c.type)).map((c) => c.person?.name))].filter(Boolean);
}

/** Turns a TVmaze show from the index into a catalog candidate. */
export const showToCandidate = (show) => ({
  ...tvmazeToCandidate(show),
  rating: show.rating?.average ?? null,
  weight: show.weight ?? 0,
  language: show.language || '',
  country: show.network?.country?.code || show.webChannel?.country?.code || '',
  showType: show.type || '',
});

/** A film on OMDb by title and year (falls back to title only). Includes vote count for popularity. */
export async function omdbMovie(title, year, apiKey) {
  let d = await omdbGet(
    { t: title, type: 'movie', plot: 'full', ...(year ? { y: String(year) } : {}) },
    apiKey,
  );
  if (!d && year) d = await omdbGet({ t: title, type: 'movie', plot: 'full' }, apiKey);
  if (!d) return null;
  return {
    ...omdbToCandidate(d),
    votes: Number(String(na(d.imdbVotes) || '0').replace(/,/g, '')) || 0,
    country: na(d.Country) || '',
    language: na(d.Language) || '',
  };
}
