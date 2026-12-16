import Link from 'next/link';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import ClubThumb from './ClubThumb';

const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(n));

/** Left column: your clubs, topics and top contributors. */
export default function Sidebar({
  clubs,
  contributors,
  tags,
  activeTag,
  activeClub,
  basePath = '/community',
}) {
  const mine = clubs.filter((c) => c.joined);
  const shown = mine.length ? mine : clubs.slice(0, 6);
  return (
    <aside className="panel box cside" aria-label="Clubs and topics">
      <nav className="cquick" aria-label="More in the community">
        <Link href="/community/challenges">
          <Icon name="trophy" /> Challenges
        </Link>
        <Link href="/community/events">
          <Icon name="cal" /> Events
        </Link>
        <Link href="/book-vs-screen">
          <Icon name="film" /> Book vs Screen
        </Link>
      </nav>
      <h2 className="h2">{mine.length ? 'My Clubs' : 'Popular Clubs'}</h2>
      <div className="clubs">
        {shown.map((c) => (
          <Link
            key={c.id}
            href={`/community/c/${c.slug}`}
            className={`club ${activeClub === c.id ? 'on' : ''}`}
            aria-current={activeClub === c.id ? 'page' : undefined}
          >
            <ClubThumb club={c} />
            <span>
              <b>{c.name}</b>
              <small>
                <Icon name="users" /> {fmt(c.members)} member{c.members === 1 ? '' : 's'}
              </small>
            </span>
          </Link>
        ))}
      </div>
      <Link className="btn btn-l wide" href="/community/clubs">
        <Icon name="plus" /> {mine.length ? 'Explore More Clubs' : 'See All Clubs'}
      </Link>

      <h2 className="h2 mt">Topics</h2>
      <div className="chips topics">
        {tags.map((t) => (
          <Link
            key={t}
            href={activeTag === t ? basePath : `${basePath}?tag=${encodeURIComponent(t)}`}
            className={`chip ${activeTag === t ? 'on' : ''}`}
            aria-current={activeTag === t ? 'true' : undefined}
          >
            #{t.replace(/\s+/g, '')}
          </Link>
        ))}
      </div>

      {contributors.length > 0 && (
        <>
          <h2 className="h2 mt">Top Contributors</h2>
          <p className="muted small">Most active this month</p>
          {contributors.map((u, i) => (
            <Link key={u.id} href={`/u/${u.username}`} className="club person">
              <Avatar name={u.name} image={u.image} username={u.username} />
              <span style={{ flex: 1 }}>
                <b className="pname">{u.name || u.username}</b>
                <small>{u.points} pts</small>
              </span>
              <span className="rank">#{i + 1}</span>
            </Link>
          ))}
        </>
      )}
    </aside>
  );
}
