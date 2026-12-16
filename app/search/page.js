import Link from 'next/link';
import Icon from '@/components/Icon';
import TitleCard from '@/components/TitleCard';
import { searchTitles } from '@/services/catalog';
import { TrackOnMount } from '@/components/analytics/Track';

export async function generateMetadata({ searchParams }) {
  const q = (await searchParams).q;
  return { title: q ? `Search: ${String(q).slice(0, 80)}` : 'Search', robots: { index: false } };
}

const TYPES = [
  ['', 'All'],
  ['BOOK', 'Books'],
  ['MOVIE', 'Movies'],
  ['SERIES', 'Series'],
];

export default async function SearchPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : '';
  const type = TYPES.some(([k]) => k && k === sp.type) ? sp.type : '';
  const results = q ? await searchTitles(q, { limit: 60, type: type || undefined }) : [];
  const href = (k) => `/search?q=${encodeURIComponent(q)}${k ? `&type=${k}` : ''}`;

  return (
    <div className="wrap searchpage">
      {q && (
        <TrackOnMount
          event={results.length ? 'search' : 'search_no_results'}
          params={{
            // Only sent if it matched the catalogue and doesn't look personal (see lib/analytics.js)
            search_term: q,
            results: results.length,
            search_type: type ? type.toLowerCase() : 'all',
            source: 'search_page',
          }}
        />
      )}
      <form action="/search" className="bigsearch" role="search">
        <Icon name="search" />
        <input
          name="q"
          defaultValue={q}
          placeholder="Search titles, authors, directors, genres…"
          aria-label="Search"
          autoFocus={!q}
        />
        {type && <input type="hidden" name="type" value={type} />}
        <button className="btn btn-p">Search</button>
      </form>
      {q && (
        <>
          <div className="sec-head" style={{ marginTop: 26 }}>
            <h1 className="h2" style={{ fontSize: 30 }}>
              {results.length ? `Results for “${q}”` : `No results for “${q}”`}
            </h1>
            <span className="sp" />
            <div className="tabs">
              {TYPES.map(([k, l]) => (
                <Link key={k} className={`pill ${type === k ? 'on' : ''}`} href={href(k)}>
                  {l}
                </Link>
              ))}
            </div>
          </div>
          {results.length ? (
            <div className="cards">
              {results.map((t) => (
                <TitleCard key={t.id} title={t} />
              ))}
            </div>
          ) : (
            <div className="panel coming" style={{ margin: '10px 0 0' }}>
              <h2>Nothing matched</h2>
              <p>Try fewer words, check the spelling, or browse by genre instead.</p>
              <div
                style={{
                  marginTop: 18,
                  display: 'flex',
                  gap: 12,
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <Link className="btn btn-p" href="/books">
                  Browse Books
                </Link>
                <Link className="btn btn-l" href="/movies">
                  Browse Movies &amp; Series
                </Link>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
