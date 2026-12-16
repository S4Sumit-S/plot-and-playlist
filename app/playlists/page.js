import Link from 'next/link';
import Icon from '@/components/Icon';
import PlaylistCard from '@/components/PlaylistCard';
import FeatureStrip from '@/components/FeatureStrip';
import CreatePlaylistButton from '@/components/playlists/CreatePlaylistButton';
import AuthGate from '@/components/AuthGate';
import { getCurrentUser } from '@/lib/session';
import { listPlaylists } from '@/services/playlists';

export const metadata = { title: 'Playlists' };
export const dynamic = 'force-dynamic';

const TABS = [
  ['mine', 'My Playlists', 'play'],
  ['liked', 'Liked', 'heart'],
  ['featured', 'Featured', 'sparkle'],
  ['community', 'Community', 'users'],
];
const TYPES = [
  ['', 'All Playlists', null],
  ['Book', 'Books', 'book'],
  ['Movie', 'Movies', 'film'],
  ['Series', 'Series', 'tv'],
];
const SORTS = [
  ['recent', 'Recently Updated'],
  ['az', 'A – Z'],
  ['size', 'Most Titles'],
  ['liked', 'Most Liked'],
];
const EMPTY = {
  mine: 'You haven’t made a playlist yet. Create one, then add titles from any title page with “Add to Playlist”.',
  liked: 'Playlists you like (tap ♥ on someone’s playlist) appear here.',
  featured: 'No featured playlists match.',
  community: 'No community playlists yet. Make yours public to share it here.',
};

export default async function PlaylistsPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const tabs = user ? TABS : TABS.filter(([k]) => k !== 'mine' && k !== 'liked');
  const tab = tabs.some(([k]) => k === sp.tab) ? sp.tab : user ? 'mine' : 'featured';
  const type = TYPES.some(([k]) => k && k === sp.type) ? sp.type : '';
  const sort = SORTS.some(([k]) => k === sp.sort) ? sp.sort : 'recent';
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 60) : '';

  const list = !user
    ? []
    : await listPlaylists({
        scope: tab,
        ownerId: user?.id,
        likedBy: user?.id,
        includePrivate: tab === 'mine',
        type: type || undefined,
        sort,
        q: q || undefined,
        limit: 120,
      });

  const href = (patch) => {
    const p = new URLSearchParams({ tab, type, sort, q, ...patch });
    for (const [k, v] of [...p]) if (!v || (k === 'sort' && v === 'recent')) p.delete(k);
    return `/playlists${p.size ? `?${p}` : ''}`;
  };

  return (
    <>
      <section className="hero phero" style={{ minHeight: 300 }}>
        <div className="bg" style={{ backgroundImage: 'url(/img/playlists.jpg)' }} />
        <div className="in" style={{ padding: '40px 40px 90px 120px' }}>
          <h1 style={{ fontSize: 62 }}>
            <Icon name="play" />
            <span>
              {user ? 'My' : 'Story'} <span className="uline accent">Playlists</span>
            </span>
          </h1>
          <p className="sub" style={{ marginTop: 12 }}>
            Your personal collection of stories — for every mood, moment and chapter of life.
          </p>
          <div style={{ marginTop: 22 }}>
            <CreatePlaylistButton signedIn={Boolean(user)} canPublish={Boolean(user?.emailVerified)} />
          </div>
        </div>
      </section>

      <div className="wrap">
        {sp.deleted && (
          <p className="ok toast" role="status">
            ✓ Playlist deleted.
          </p>
        )}
        {!user ? (
          <AuthGate
            icon="play"
            title="Log in to explore playlists"
            text="Playlists are where members collect books, movies and series for every mood. Log in or create a free account to browse them and make your own."
            perks={[
              ['plus', 'Create playlists for any mood or theme'],
              ['sparkle', 'Browse 21 featured playlists and the community’s picks'],
              ['heart', 'Like playlists and keep them in one place'],
              ['link', 'Share your playlists with friends'],
            ]}
            callbackUrl="/playlists"
          />
        ) : (
          <div className="panel box plhub">
            <nav className="pltabs" aria-label="Playlist lists">
              {tabs.map(([k, label, icon]) => (
                <Link
                  key={k}
                  href={href({ tab: k })}
                  className={tab === k ? 'on' : ''}
                  aria-current={tab === k ? 'page' : undefined}
                >
                  <Icon name={icon} /> {label}
                </Link>
              ))}
            </nav>
            <div className="plfilters">
              {TYPES.map(([k, label, icon]) => (
                <Link key={label} className={`pill ${type === k ? 'on' : ''}`} href={href({ type: k })}>
                  {icon && <Icon name={icon} />}
                  {label}
                </Link>
              ))}
              <span className="sp" />
              <form action="/playlists" className="plsearch" role="search">
                <input type="hidden" name="tab" value={tab} />
                {type && <input type="hidden" name="type" value={type} />}
                <input
                  className="field"
                  name="q"
                  defaultValue={q}
                  placeholder="Find a playlist…"
                  aria-label="Find a playlist"
                />
              </form>
              <span className="sortlinks" aria-label="Sort by">
                Sort:
                {SORTS.map(([k, label]) => (
                  <Link key={k} href={href({ sort: k })} className={sort === k ? 'on' : ''}>
                    {label}
                  </Link>
                ))}
              </span>
            </div>
            {list.length ? (
              <div className="pl-grid">
                {list.map((p) => (
                  <PlaylistCard key={p.id} playlist={p} showOwner={tab !== 'mine'} />
                ))}
              </div>
            ) : (
              <div className="plempty">
                <Icon name="play" />
                <p>{q || type ? 'No playlists match. Try clearing the filters.' : EMPTY[tab]}</p>
                {tab === 'mine' && (
                  <CreatePlaylistButton
                    signedIn
                    canPublish={Boolean(user?.emailVerified)}
                    label="Create your first playlist"
                    className="btn btn-l"
                  />
                )}
              </div>
            )}
          </div>
        )}
        <FeatureStrip
          style={{ margin: '30px 0 50px' }}
          items={[
            { icon: 'play', label: 'Curate Your World', sub: 'Create mood-based or theme playlists' },
            { icon: 'sparkle', label: 'Mix & Match', sub: 'Add books, movies and series together' },
            { icon: 'users', label: 'Share with the Community', sub: 'Let others discover your favourites' },
            { icon: 'bookmark', label: 'Save for Later', sub: 'Keep titles you want to explore' },
          ]}
        />
      </div>
    </>
  );
}
