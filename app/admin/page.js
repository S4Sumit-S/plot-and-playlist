import Link from 'next/link';
import { requireAdmin } from '@/lib/session';
import { db, schema } from '@/lib/db';
import Icon from '@/components/Icon';
import AdminNav from '@/components/admin/AdminNav';
import Notice from '@/components/admin/Notice';
import SubmitButton from '@/components/admin/SubmitButton';
import { catalogStats } from '@/services/admin-catalog';
import { countNeedingSync, keysFromEnv } from '@/db/sync-metadata';
import { screenSources } from '@/lib/metadata-sources';
import { syncBatch } from './actions';

export const metadata = { title: 'Admin' };
export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const keys = keysFromEnv();
  const src = screenSources(keys);
  const [stats, todo, ...counts] = await Promise.all([
    catalogStats(),
    countNeedingSync(db, { keys }),
    db.$count(schema.users),
    db.$count(schema.genres),
    db.$count(schema.playlists),
    db.$count(schema.posts),
    db.$count(schema.communities),
    db.$count(schema.challenges),
    db.$count(schema.badges),
  ]);
  const site = ['Users', 'Genres', 'Playlists', 'Posts', 'Communities', 'Challenges', 'Badges'];
  const synced = sp.synced != null;

  return (
    <div className="wrap admin">
      <AdminNav active="/admin" />
      <h1 className="h2" style={{ fontSize: 38 }}>
        Overview
      </h1>
      <Notice
        ok={
          synced &&
          !Number(sp.failed) &&
          (Number(sp.synced)
            ? `Checked ${Number(sp.synced)} title(s): ${Number(sp.updated) || 0} updated with new covers or details.`
            : 'Nothing left to sync.')
        }
        error={
          synced && Number(sp.failed)
            ? `${Number(sp.failed)} lookup(s) failed: ${String(sp.msg || 'check your connection or TMDB key').slice(0, 120)}`
            : null
        }
      />

      <h2 className="h2 sub2">Catalog</h2>
      <div className="kvgrid">
        {[
          ['Books', stats.books, 'book', '/admin/titles?type=BOOK'],
          ['Movies', stats.movies, 'film', '/admin/titles?type=MOVIE'],
          ['Series', stats.series, 'tv', '/admin/titles?type=SERIES'],
          ['Missing cover', stats.missingCover, 'image', '/admin/titles?missing=cover'],
          ['Missing synopsis', stats.missingSynopsis, 'msg', '/admin/titles?missing=synopsis'],
        ].map(([label, n, icon, href]) => (
          <Link key={label} className="stat" href={href}>
            <Icon name={icon} />
            <div>
              <b>{n}</b>
              <small>{label}</small>
            </div>
          </Link>
        ))}
      </div>

      <div className="panel box syncbox">
        <div>
          <h2 className="h2 sub2" style={{ margin: 0 }}>
            Covers &amp; details sync
          </h2>
          <p>
            Fetches covers, synopses, years and IMDb ratings. Only empty fields are filled, so your edits are
            never overwritten.
          </p>
          <ul className="sources">
            <li>
              <span className="okdot">●</span> Books → <b>Open Library</b>
            </li>
            <li>
              <span className="okdot">●</span> Series → <b>{src.series}</b>
            </li>
            <li>
              {src.movies ? (
                <>
                  <span className="okdot">●</span> Movies → <b>{src.movies}</b>
                </>
              ) : (
                <span className="warn">
                  ● Movies → not set up. Add a free <code>OMDB_API_KEY</code> to <code>.env</code> (see
                  README).
                </span>
              )}
            </li>
            <li>
              {keys.omdb ? (
                <>
                  <span className="okdot">●</span> IMDb ratings → <b>OMDb</b>
                </>
              ) : (
                <span className="hint">● IMDb ratings → need an OMDb key</span>
              )}
            </li>
          </ul>
          <p>
            <b>{todo}</b> title(s) waiting.
          </p>
          <p className="hint">
            Each click works for about 25 seconds (roughly 20 books). For the whole catalog at once, run{' '}
            <code>npm run covers:sync</code> in the terminal.
          </p>
        </div>
        <form action={syncBatch}>
          <label className="hint" style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10 }}>
            <input type="checkbox" name="retry" /> Also retry titles that found nothing before
          </label>
          <SubmitButton busy="Syncing… (up to 25s)">
            <Icon name="sparkle" /> Sync next batch
          </SubmitButton>
        </form>
      </div>

      <h2 className="h2 sub2">Site</h2>
      <div className="kvgrid">
        {site.map((label, i) => (
          <div key={label} className="stat">
            <div>
              <b>{counts[i]}</b>
              <small>{label}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
