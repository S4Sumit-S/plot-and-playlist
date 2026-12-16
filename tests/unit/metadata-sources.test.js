import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  lookupBook,
  lookupScreen,
  lookupTmdb,
  searchTmdb,
  bookByIsbn,
  lookupOmdb,
  lookupTvmaze,
  screenSources,
} from '@/lib/metadata-sources';

const json = (body, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );

afterEach(() => vi.unstubAllGlobals());

describe('Open Library', () => {
  it('finds a cover, year, work id and cleans the description', async () => {
    const fetch = vi.fn((url) =>
      String(url).includes('/search.json')
        ? json({
            docs: [
              {
                key: '/works/OL1W',
                title: 'Dune',
                author_name: ['Frank Herbert'],
                first_publish_year: 1965,
                cover_i: 42,
              },
            ],
          })
        : json({ description: { value: 'Spice and sand. ([source][1])' } }),
    );
    vi.stubGlobal('fetch', fetch);
    const r = await lookupBook({ title: 'Dune', creator: 'Frank Herbert' });
    expect(r).toMatchObject({ year: 1965, openLibraryId: 'OL1W', synopsis: 'Spice and sand.' });
    expect(r.coverUrl).toMatch(/\/b\/id\/42-L\.jpg$/);
    expect(String(fetch.mock.calls[0][0])).toContain('author=Frank+Herbert');
  });

  it('returns null when nothing matches', async () => {
    vi.stubGlobal('fetch', () => json({ docs: [] }));
    expect(await lookupBook({ title: 'Nope', creator: 'Nobody' })).toBeNull();
  });

  it('looks up a book by ISBN', async () => {
    vi.stubGlobal('fetch', (url) =>
      String(url).includes('isbn%3A9780735211292')
        ? json({
            docs: [{ key: '/works/OL2W', title: 'Atomic Habits', author_name: ['James Clear'], cover_i: 7 }],
          })
        : json({ description: 'Tiny changes.' }),
    );
    expect(await bookByIsbn('978-0-7352-1129-2')).toMatchObject({
      title: 'Atomic Habits',
      isbn: '9780735211292',
      synopsis: 'Tiny changes.',
    });
  });
});

describe('TMDB', () => {
  it('needs a key', async () => {
    expect(await lookupTmdb({ title: 'Dune', type: 'MOVIE' }, '')).toBeNull();
    await expect(searchTmdb('Dune', 'movie', '')).rejects.toThrow(/TMDB_API_KEY/);
  });

  it('uses the year and returns poster + overview', async () => {
    const fetch = vi.fn(() =>
      json({
        results: [
          {
            id: 9,
            title: 'Dune: Part Two',
            poster_path: '/x.jpg',
            overview: 'War.',
            release_date: '2024-03-01',
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetch);
    const r = await lookupScreen(
      { title: 'Dune: Part Two', type: 'MOVIE', year: 2024 },
      { tmdb: 'k'.repeat(32) },
    );
    expect(r).toEqual({
      coverUrl: expect.stringMatching(/w500\/x\.jpg$/),
      synopsis: 'War.',
      year: 2024,
      tmdbId: 9,
    });
    const url = String(fetch.mock.calls[0][0]);
    expect(url).toContain('/search/movie');
    expect(url).toContain('primary_release_year=2024');
    expect(url).toContain('api_key=');
  });

  it('sends long read tokens as a Bearer header', async () => {
    const fetch = vi.fn(() => json({ results: [] }));
    vi.stubGlobal('fetch', fetch);
    await lookupScreen({ title: 'Fleabag', type: 'SERIES' }, { tmdb: 'x'.repeat(200) });
    expect(String(fetch.mock.calls[0][0])).toContain('/search/tv');
    expect(fetch.mock.calls[0][1].headers.Authorization).toMatch(/^Bearer /);
  });

  it('reports a bad key clearly', async () => {
    vi.stubGlobal('fetch', () => json({ status_message: 'Invalid API key' }, 401));
    await expect(lookupScreen({ title: 'Dune', type: 'MOVIE' }, { tmdb: 'bad' })).rejects.toThrow(/401/);
  });
});

describe('OMDb (movies + IMDb ratings)', () => {
  const dune = {
    Response: 'True',
    Title: 'Dune: Part Two',
    Year: '2024',
    Type: 'movie',
    Director: 'Denis Villeneuve',
    Plot: 'Paul unites with the Fremen.',
    Poster: 'https://m.media-amazon.com/images/M/abc._V1_SX300.jpg',
    imdbID: 'tt15239678',
    imdbRating: '8.5',
    Genre: 'Action, Adventure, Drama',
  };

  it('returns poster (sharper size), plot, director, IMDb id and rating', async () => {
    const fetch = vi.fn(() => json(dune));
    vi.stubGlobal('fetch', fetch);
    const r = await lookupOmdb({ title: 'Dune: Part Two', type: 'MOVIE', year: 2024 }, 'key');
    expect(r).toMatchObject({
      year: 2024,
      imdbId: 'tt15239678',
      imdbRating: 8.5,
      creator: 'Denis Villeneuve',
      synopsis: 'Paul unites with the Fremen.',
    });
    expect(r.coverUrl).toMatch(/_V1_SX600\.jpg$/);
    const url = String(fetch.mock.calls[0][0]);
    expect(url).toContain('t=Dune');
    expect(url).toContain('y=2024');
    expect(url).toContain('type=movie');
  });

  it('retries without the year, treats "N/A" as empty, and returns null when not found', async () => {
    const calls = [];
    vi.stubGlobal('fetch', (url) => {
      calls.push(String(url));
      return calls.length === 1
        ? json({ Response: 'False', Error: 'Movie not found!' })
        : json({ ...dune, Poster: 'N/A', imdbRating: 'N/A' });
    });
    const r = await lookupOmdb({ title: 'Dune: Part Two', type: 'MOVIE', year: 1999 }, 'key');
    expect(calls).toHaveLength(2);
    expect(calls[1]).not.toMatch(/[?&]y=/);
    expect(r.coverUrl).toBeNull();
    expect(r.imdbRating).toBeNull();
    vi.stubGlobal('fetch', () => json({ Response: 'False', Error: 'Movie not found!' }));
    expect(await lookupOmdb({ title: 'Nope', type: 'MOVIE' }, 'key')).toBeNull();
  });

  it('reports a bad key or the daily limit', async () => {
    vi.stubGlobal('fetch', () => json({ Response: 'False', Error: 'Invalid API key!' }, 401));
    await expect(lookupOmdb({ title: 'Dune', type: 'MOVIE' }, 'bad')).rejects.toThrow(/Invalid API key/);
    vi.stubGlobal('fetch', () => json({ Response: 'False', Error: 'Request limit reached!' }, 401));
    await expect(lookupOmdb({ title: 'Dune', type: 'MOVIE' }, 'k')).rejects.toThrow(/limit reached/);
  });
});

describe('TVmaze (series, no key)', () => {
  const show = (id, name, premiered) => ({
    id,
    name,
    premiered,
    summary: '<p>A <b>clever</b> show.</p>',
    image: { medium: 'https://static.tvmaze.com/m.jpg', original: 'https://static.tvmaze.com/o.jpg' },
    externals: { imdb: 'tt5687612' },
    network: { name: 'BBC Three' },
    genres: ['Comedy', 'Drama'],
  });

  it('picks the show that premiered in the right year and cleans the summary', async () => {
    vi.stubGlobal('fetch', () =>
      json([{ show: show(1, 'Fleabag', '2003-01-01') }, { show: show(2, 'Fleabag', '2016-07-21') }]),
    );
    const r = await lookupTvmaze({ title: 'Fleabag', year: 2016 });
    expect(r).toMatchObject({
      tvmazeId: 2,
      year: 2016,
      synopsis: 'A clever show.',
      imdbId: 'tt5687612',
      creator: 'BBC Three',
    });
    expect(r.coverUrl).toBe('https://static.tvmaze.com/o.jpg');
  });

  it('adds the IMDb rating from OMDb when an OMDb key is set', async () => {
    vi.stubGlobal('fetch', (url) =>
      String(url).includes('tvmaze')
        ? json([{ show: show(2, 'Fleabag', '2016-07-21') }])
        : json({
            Response: 'True',
            Title: 'Fleabag',
            Type: 'series',
            Year: '2016–2019',
            imdbID: 'tt5687612',
            imdbRating: '8.7',
            Poster: 'N/A',
          }),
    );
    const r = await lookupScreen({ title: 'Fleabag', type: 'SERIES', year: 2016 }, { omdb: 'key' });
    expect(r).toMatchObject({ tvmazeId: 2, imdbRating: 8.7, coverUrl: 'https://static.tvmaze.com/o.jpg' });
  });

  it('works with no keys at all', async () => {
    vi.stubGlobal('fetch', () => json([{ show: show(3, 'Sherlock', '2010-07-25') }]));
    expect((await lookupScreen({ title: 'Sherlock', type: 'SERIES' }, {})).tvmazeId).toBe(3);
  });
});

describe('choosing sources', () => {
  it('uses TVmaze/OMDb by default and TMDB when its key is set', () => {
    expect(screenSources({})).toEqual({ movies: null, series: 'TVmaze' });
    expect(screenSources({ omdb: 'k' })).toEqual({ movies: 'OMDb', series: 'TVmaze' });
    expect(screenSources({ omdb: 'k', tmdb: 't' })).toEqual({ movies: 'TMDB', series: 'TMDB' });
  });
  it('skips movies when no movie source is set up', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await lookupScreen({ title: 'Dune', type: 'MOVIE' }, {})).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
