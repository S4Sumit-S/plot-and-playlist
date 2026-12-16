import Link from 'next/link';
import Cover from '@/components/Cover';
import { history } from '@/services/profiles';
import { shelfLabel } from '@/lib/shelf-rules';

export default async function HistoryTab({ user }) {
  const groups = await history(user.id);
  return (
    <section className="panel box pmain">
      <h2 className="h2">Watch &amp; Read History</h2>
      {!groups.length && <p className="muted empty">Finished titles appear here, grouped by month.</p>}
      {groups.map((g) => (
        <div key={g.key} className="hgroup">
          <h3>
            {g.key} <small className="muted">· {g.items.length}</small>
          </h3>
          {g.items.map((e) => (
            <Link key={e.titleId} href={`/title/${e.title.slug}`} className="hrow">
              <Cover title={e.title} small />
              <div>
                <b>{e.title.title}</b>
                <small className="muted">
                  {e.title.creator} · {e.title.type}
                </small>
              </div>
              <span className="muted small">
                {shelfLabel(e.title.type, 'FINISHED')}{' '}
                {(e.finishedAt || e.updatedAt).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                })}
              </span>
            </Link>
          ))}
        </div>
      ))}
    </section>
  );
}
