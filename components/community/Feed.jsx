import Link from 'next/link';
import Icon from '@/components/Icon';
import PostCard from './PostCard';

/** How many posts to show for ?n= (20 at a time, at most 200). */
export const pageSize = (n) => Math.min(200, Math.max(20, Number(n) || 20));

export const FEED_TABS = [
  ['trending', 'Trending'],
  ['latest', 'Latest'],
  ['following', 'Following'],
  ['saved', 'Saved'],
  ['mine', 'My Posts'],
];

const EMPTY = {
  trending: 'Nothing here yet. Start the first discussion above!',
  latest: 'Nothing here yet. Start the first discussion above!',
  following: 'Posts from people you follow and clubs you join show up here.',
  saved: 'Tap the bookmark on any post to save it for later.',
  mine: 'You haven’t posted yet. Share a thought above!',
};

/** Tabs + list of posts + "Show more". `path` is the page the tabs link to. */
export default function Feed({ posts, more, viewer, tab, tag, n, path = '/community', tabs = FEED_TABS }) {
  const q = (o) => {
    const p = new URLSearchParams();
    const t = o.tab ?? tab;
    if (t && t !== tabs[0][0]) p.set('tab', t);
    if (o.tag ?? tag) p.set('tag', o.tag ?? tag);
    if (o.n) p.set('n', o.n);
    const s = p.toString();
    return s ? `${path}?${s}` : path;
  };
  return (
    <>
      <nav className="tabs ftabs" aria-label="Feed">
        {tabs.map(([k, label]) => (
          <Link
            key={k}
            href={q({ tab: k, n: 0 })}
            className={`pill ${tab === k ? 'on' : ''}`}
            aria-current={tab === k ? 'page' : undefined}
            scroll={false}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tag && (
        <p className="filterbar">
          Showing <b>#{tag.replace(/\s+/g, '')}</b> posts ·{' '}
          <Link href={q({ tag: '' })} scroll={false}>
            Show all topics
          </Link>
        </p>
      )}
      <div className="feed">
        {posts.map((p) => (
          <PostCard key={p.id} post={p} viewer={viewer} />
        ))}
        {posts.length === 0 && <div className="panel post empty muted">{EMPTY[tab] || EMPTY.latest}</div>}
      </div>
      {more && (
        <div className="more-row">
          <Link className="btn btn-l" href={q({ n: n + 20 })} scroll={false}>
            <Icon name="chevD" /> Show more posts
          </Link>
        </div>
      )}
    </>
  );
}
