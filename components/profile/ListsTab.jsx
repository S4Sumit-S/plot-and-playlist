import Link from 'next/link';
import TitleCard from '@/components/TitleCard';
import { listShelf } from '@/services/library';
import { SHELF_TABS, progressText } from '@/lib/shelf-rules';

const TYPES = [
  ['', 'All'],
  ['Book', 'Books'],
  ['Movie', 'Movies'],
  ['Series', 'Series'],
];
const SORTS = [
  ['recent', 'Recently updated'],
  ['title', 'Title A–Z'],
  ['rating', 'Highest rated'],
];

export default async function ListsTab({ user, sp, base }) {
  const fav = sp.fav === '1';
  const shelf = SHELF_TABS.some(([k]) => k === sp.shelf) ? sp.shelf : fav ? '' : 'IN_PROGRESS';
  const type = TYPES.some(([k]) => k && k === sp.type) ? sp.type : '';
  const sort = SORTS.some(([k]) => k === sp.sort) ? sp.sort : 'recent';

  const all = await listShelf(user.id);
  const count = (pred) => all.filter((e) => pred(e) && (!type || e.title.type === type)).length;
  let items = all.filter(
    (e) =>
      (fav ? e.favourite : e.status === shelf) &&
      (!type || e.title.type === type) &&
      (!fav || !shelf || e.status === shelf),
  );
  if (sort === 'title') items = items.toSorted((a, b) => a.title.title.localeCompare(b.title.title));
  if (sort === 'rating') items = items.toSorted((a, b) => b.title.rating - a.title.rating);

  const href = (patch) => {
    const q = new URLSearchParams({ tab: 'lists' });
    const next = { shelf: fav ? '' : shelf, type, sort, fav: fav ? '1' : '', ...patch };
    for (const [k, v] of Object.entries(next)) if (v && !(k === 'sort' && v === 'recent')) q.set(k, v);
    return `${base}?${q}`;
  };

  return (
    <section className="panel box pmain">
      <h2 className="h2">My Lists</h2>
      <div className="tabs">
        {SHELF_TABS.map(([k, label]) => (
          <Link
            key={k}
            className={`pill ${!fav && shelf === k ? 'on' : ''}`}
            href={href({ shelf: k, fav: '' })}
          >
            {label} <small>{count((e) => e.status === k)}</small>
          </Link>
        ))}
        <Link className={`pill ${fav ? 'on' : ''}`} href={href({ shelf: '', fav: '1' })}>
          ♥ Favourites <small>{count((e) => e.favourite)}</small>
        </Link>
      </div>
      <div className="listfilters">
        <div className="tabs">
          {TYPES.map(([k, label]) => (
            <Link key={label} className={`pill sm ${type === k ? 'on' : ''}`} href={href({ type: k })}>
              {label}
            </Link>
          ))}
        </div>
        <div className="tabs">
          {SORTS.map(([k, label]) => (
            <Link key={k} className={`pill sm ${sort === k ? 'on' : ''}`} href={href({ sort: k })}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      {items.length ? (
        <div className="cards">
          {items.map((e) => (
            <div key={e.titleId} className="listcard">
              <TitleCard title={e.title} />
              {e.status === 'IN_PROGRESS' && (
                <small className="muted">{progressText(e, e.title.type.toUpperCase())}</small>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted empty">Nothing here yet.</p>
      )}
    </section>
  );
}
