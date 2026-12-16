import Link from 'next/link';
import { requireAdmin } from '@/lib/session';
import AdminNav from '@/components/admin/AdminNav';
import Notice from '@/components/admin/Notice';
import SubmitButton from '@/components/admin/SubmitButton';
import Icon from '@/components/Icon';
import { GENRE_LABELS } from '@/services/catalog';
import { findExisting } from '@/services/admin-catalog';
import { searchBooks, searchTmdb, searchOmdb, searchTvmaze, screenSources } from '@/lib/metadata-sources';
import { guessGenre, guessGenreFromNames } from '@/lib/cover-palette';
import { keysFromEnv } from '@/db/sync-metadata';
import { importCandidate, importIsbn } from '../actions';

export const metadata = { title: 'Import · Admin' };
export const dynamic = 'force-dynamic';

const KINDS = ['book', 'movie', 'tv'];
const ERRORS = {
  isbn: 'An ISBN has 10 or 13 digits.',
  notfound: 'No book with that ISBN on Open Library.',
  network: 'Couldn’t reach Open Library.',
};

function GenreSelect({ value }) {
  return (
    <select name="genre" defaultValue={value} aria-label="Genre">
      {Object.entries(GENRE_LABELS).map(([k, l]) => (
        <option key={k} value={k}>
          {l}
        </option>
      ))}
    </select>
  );
}

export default async function ImportPage({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 100) : '';
  const kind = KINDS.includes(sp.kind) ? sp.kind : 'book';
  const keys = keysFromEnv();
  const src = screenSources(keys);
  const label = {
    book: 'Books (Open Library)',
    movie: `Movies (${src.movies || 'needs OMDb key'})`,
    tv: `Series (${src.series})`,
  };
  const search = (term) =>
    kind === 'book'
      ? searchBooks(term)
      : keys.tmdb
        ? searchTmdb(term, kind, keys.tmdb)
        : kind === 'tv'
          ? searchTvmaze(term)
          : searchOmdb(term, kind, keys.omdb);

  let results = [];
  let error = sp.error
    ? `${ERRORS[sp.error] || 'Something went wrong.'}${sp.msg ? ` (${sp.msg})` : ''}`
    : null;
  if (q) {
    try {
      results = await search(q);
      results = await Promise.all(results.map(async (c) => ({ ...c, existing: await findExisting(c) })));
    } catch (e) {
      error = `Search failed: ${e.message}`;
    }
  }

  return (
    <div className="wrap admin">
      <AdminNav active="/admin/import" />
      <h1 className="h2" style={{ fontSize: 38 }}>
        Import titles
      </h1>
      <p className="hint">
        Find a book on Open Library, a movie on {src.movies || 'OMDb'} or a series on {src.series}, and add it
        with its cover and details in one click.
      </p>
      <Notice error={error} />

      <form className="afilters" action="/admin/import" style={{ marginTop: 14 }}>
        <select name="kind" defaultValue={kind} aria-label="Source">
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {label[k]}
            </option>
          ))}
        </select>
        <input
          name="q"
          defaultValue={q}
          placeholder="Title, author or director…"
          aria-label="Search"
          required
        />
        <button className="btn btn-p btn-sm">
          <Icon name="search" /> Search
        </button>
      </form>
      {kind === 'movie' && !src.movies && (
        <div className="err">
          Movies need a free OMDb key. Add <code>OMDB_API_KEY</code> to your <code>.env</code> file and
          restart the app.
        </div>
      )}

      {results.length > 0 && (
        <div className="panel atable-wrap">
          <table className="atable">
            <tbody>
              {results.map((c) => (
                <tr key={c.sourceKey}>
                  <td>
                    <span
                      className="athumb big"
                      style={{
                        background: c.coverUrl
                          ? `url(${c.coverUrl}) center/cover`
                          : 'linear-gradient(160deg,#7a1530,#3a0d1d)',
                      }}
                    />
                  </td>
                  <td>
                    <b>{c.title}</b>
                    <div className="hint">
                      {[
                        c.creator,
                        c.year,
                        c.type === 'BOOK' ? 'Book' : c.type === 'SERIES' ? 'Series' : 'Movie',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    {c.synopsis && <div className="hint clamp2">{c.synopsis}</div>}
                  </td>
                  <td style={{ width: 360 }}>
                    {c.existing ? (
                      <Link className="link" href={`/admin/titles/${c.existing.id}`}>
                        Already in catalog: edit <Icon name="arrowR" />
                      </Link>
                    ) : (
                      <form action={importCandidate} className="importrow">
                        {[
                          'sourceKey',
                          'type',
                          'title',
                          'creator',
                          'year',
                          'coverUrl',
                          'synopsis',
                          'openLibraryId',
                          'isbn',
                          'tmdbId',
                          'imdbId',
                          'tvmazeId',
                          'imdbRating',
                        ].map(
                          (k) =>
                            c[k] != null && <input key={k} type="hidden" name={k} value={String(c[k])} />,
                        )}
                        <GenreSelect
                          value={
                            c.type === 'BOOK'
                              ? 'drama'
                              : c.tmdbGenres
                                ? guessGenre(c.tmdbGenres)
                                : guessGenreFromNames(c.tvmazeGenres || c.omdbGenres)
                          }
                        />
                        <SubmitButton className="btn btn-p btn-sm" busy="Importing…">
                          <Icon name="plus" /> Import
                        </SubmitButton>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q && !results.length && !error && <p className="hint">No results for “{q}”.</p>}

      <div className="panel box" style={{ marginTop: 26 }}>
        <h2 className="h2 sub2" style={{ marginTop: 0 }}>
          Quick add a book by ISBN
        </h2>
        <form action={importIsbn} className="afilters">
          <input
            name="isbn"
            placeholder="e.g. 9780735211292"
            aria-label="ISBN"
            required
            inputMode="numeric"
          />
          <GenreSelect value="drama" />
          <SubmitButton className="btn btn-p btn-sm" busy="Looking up…">
            Add book
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}
