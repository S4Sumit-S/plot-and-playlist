import Link from 'next/link';
import { requireAdmin } from '@/lib/session';
import AdminNav from '@/components/admin/AdminNav';
import Notice from '@/components/admin/Notice';
import Icon from '@/components/Icon';
import { listTitles } from '@/services/admin-catalog';

export const metadata = { title: 'Titles · Admin' };
export const dynamic = 'force-dynamic';

const TYPE = { BOOK: 'Book', MOVIE: 'Movie', SERIES: 'Series' };

export default async function AdminTitles({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : '';
  const type = sp.type || '';
  const missing = sp.missing || '';
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total, pages } = await listTitles({ q, type, missing, page });
  const qs = (o) => {
    const p = new URLSearchParams({ q, type, missing, page: String(page), ...o });
    for (const [k, v] of [...p]) if (!v || (k === 'page' && v === '1')) p.delete(k);
    return `/admin/titles${p.size ? `?${p}` : ''}`;
  };

  return (
    <div className="wrap admin">
      <AdminNav active="/admin/titles" />
      <div className="sec-head" style={{ margin: '0 0 16px' }}>
        <h1 className="h2" style={{ fontSize: 38 }}>
          Titles <small className="count">{total}</small>
        </h1>
        <span className="sp" />
        <Link className="btn btn-l" href="/admin/import">
          <Icon name="search" /> Import
        </Link>
        <Link className="btn btn-p" href="/admin/titles/new">
          <Icon name="plus" /> Add title
        </Link>
      </div>
      <Notice ok={sp.deleted && 'Title deleted.'} />

      <form className="afilters" action="/admin/titles">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search title, author or director…"
          aria-label="Search titles"
        />
        <select name="type" defaultValue={type} aria-label="Type">
          <option value="">All types</option>
          <option value="BOOK">Books</option>
          <option value="MOVIE">Movies</option>
          <option value="SERIES">Series</option>
        </select>
        <select name="missing" defaultValue={missing} aria-label="Missing">
          <option value="">Any details</option>
          <option value="cover">Missing cover</option>
          <option value="synopsis">Missing synopsis</option>
        </select>
        <button className="btn btn-p btn-sm">Filter</button>
        {(q || type || missing) && (
          <Link className="link" href="/admin/titles">
            Clear
          </Link>
        )}
      </form>

      <div className="panel atable-wrap">
        <table className="atable">
          <thead>
            <tr>
              <th />
              <th>Title</th>
              <th>Type</th>
              <th>Author / director</th>
              <th>Year</th>
              <th>Cover</th>
              <th>Synopsis</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td>
                  <span
                    className="athumb"
                    style={{
                      background: `${t.coverUrl ? `url(${t.coverUrl}) center/cover,` : ''}linear-gradient(160deg,${t.coverColors?.[0] || '#7a1530'},${t.coverColors?.[1] || '#3a0d1d'})`,
                    }}
                  />
                </td>
                <td>
                  <Link href={`/admin/titles/${t.id}`}>
                    <b>{t.title}</b>
                  </Link>
                </td>
                <td>{TYPE[t.type]}</td>
                <td>{t.creator}</td>
                <td>{t.year || '—'}</td>
                <td>{t.coverUrl ? <span className="yes">✓</span> : <span className="no">—</span>}</td>
                <td>{t.hasSynopsis ? <span className="yes">✓</span> : <span className="no">—</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <Link className="link" href={`/admin/titles/${t.id}`}>
                    Edit
                  </Link>{' '}
                  ·{' '}
                  <Link className="link" href={`/title/${t.slug}`}>
                    View
                  </Link>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 30, color: 'var(--muted)' }}>
                  No titles match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          {page > 1 && (
            <Link className="pill" href={qs({ page: String(page - 1) })}>
              ← Previous
            </Link>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link className="pill" href={qs({ page: String(page + 1) })}>
              Next →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
