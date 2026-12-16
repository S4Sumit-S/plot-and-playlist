'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import ThemeToggle from './ThemeToggle';
import { signOutAction } from '@/app/actions/auth';
import { markAllReadAction } from '@/app/community/actions';
import Avatar from './Avatar';
import { track } from '@/lib/analytics';

const NAV = [
  ['/', 'Home'],
  ['/books', 'Books'],
  ['/movies', 'Movies & Series'],
  ['/playlists', 'My Playlists'],
  ['/community', 'Community'],
];

const initials = (name = '') =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const ago = (d) => {
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export default function HeaderClient({ user }) {
  const path = usePathname();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  // Which menu is open ('search' | 'notes' | 'me'), remembered per page so navigating closes it.
  const [menu, setMenu] = useState({ which: null, path });
  const open = menu.path === path ? menu.which : null;
  const setOpen = (which) => setMenu({ which, path });
  const [unread, setUnread] = useState(0);
  const [notes, setNotes] = useState(null);
  const box = useRef(null);

  const active = (href) =>
    href === '/' ? ['/', '/login', '/signup', '/quiz'].includes(path) : path.startsWith(href);

  const [ring, setRing] = useState(false);
  const seen = useRef(0);
  const signedIn = Boolean(user);

  // Unread notifications stay current without reloading: checked on every page change, every
  // 30 seconds while the tab is open and visible, and as soon as you come back to the tab.
  useEffect(() => {
    if (!signedIn) return;
    let ctrl;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      ctrl?.abort();
      ctrl = new AbortController();
      fetch('/api/notifications', { signal: ctrl.signal, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          // A short wiggle of the bell when something new has arrived
          if (d.unread > seen.current) {
            setRing(true);
            setTimeout(() => setRing(false), 1200);
          }
          seen.current = d.unread;
          setUnread(d.unread);
        })
        .catch(() => {});
    };
    check();
    const timer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      ctrl?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [path, signedIn]);

  const openNotes = () => {
    if (open === 'notes') return setOpen(null);
    setOpen('notes');
    if (!user) return;
    fetch('/api/notifications?items=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setNotes(d.items);
        if (d.unread)
          markAllReadAction().then(() => {
            seen.current = 0;
            setUnread(0);
          });
      })
      .catch(() => {});
  };

  // Debounced search against /api/search
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => {
          setResults(d.results);
          setMenu({ which: 'search', path: window.location.pathname });
        })
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  // Picking a title from the quick-search list (it matched the catalogue, so the words may be counted).
  const pick = (r) => {
    track('search', {
      search_term: q,
      results: results.length,
      search_type: 'all',
      source: 'quick_search',
    });
    router.push(`/title/${r.slug}`);
  };

  // Close menus on outside click / Escape / navigation
  useEffect(() => {
    const onDoc = (e) => !box.current?.contains(e.target) && setMenu((m) => ({ ...m, which: null }));
    const onKey = (e) => e.key === 'Escape' && setMenu((m) => ({ ...m, which: null }));
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  return (
    <>
      <nav className="main" aria-label="Main">
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className={active(href) ? 'on' : ''}>
            {label}
          </Link>
        ))}
      </nav>
      <div ref={box} style={{ display: 'contents' }}>
        <div className="search" role="search">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search for a title, genre, actor, author…"
            autoComplete="off"
            aria-label="Search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (!e.target.value.trim()) setOpen(null);
            }}
            onFocus={() => q.trim() && setOpen('search')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
            }}
          />
          <div className={`drop ${open === 'search' ? 'open' : ''}`}>
            {results.length ? (
              results.map((r) => (
                <div
                  key={r.id}
                  className="sr"
                  role="link"
                  tabIndex={0}
                  onClick={() => pick(r)}
                  onKeyDown={(e) => e.key === 'Enter' && pick(r)}
                >
                  <span
                    className="mini"
                    style={{
                      background: `${r.coverUrl ? `url(${r.coverUrl}) center/cover,` : ''}linear-gradient(160deg,${r.colors[0]},${r.colors[1]})`,
                    }}
                  />
                  <span>
                    <b>{r.title}</b>
                    <small>
                      {r.type} · {r.creator} · {r.genres.join(', ')}
                    </small>
                  </span>
                </div>
              ))
            ) : (
              <div style={{ padding: 12, color: 'var(--muted)' }}>No stories match “{q}”</div>
            )}
            {results.length > 0 && (
              <Link
                className="sr"
                style={{ justifyContent: 'center', color: 'var(--wine)', fontWeight: 600 }}
                href={`/search?q=${encodeURIComponent(q.trim())}`}
              >
                See all results <Icon name="arrowR" />
              </Link>
            )}
          </div>
        </div>
        <div className="tools">
          <ThemeToggle />
          <button
            className={`iconbtn ${ring ? 'ring' : ''}`}
            aria-label={unread ? `Notifications (${unread} new)` : 'Notifications'}
            aria-expanded={open === 'notes'}
            onClick={openNotes}
          >
            <Icon name="bell" />
            {unread > 0 && <span className="count">{unread > 9 ? '9+' : unread}</span>}
          </button>
          <button
            className="iconbtn"
            aria-label="Account"
            onClick={() => setOpen(open === 'me' ? null : 'me')}
          >
            <span className="avatar">
              {user?.image ? (
                <img src={user.image} alt="" />
              ) : user ? (
                initials(user.name)
              ) : (
                <Icon name="user" />
              )}
            </span>
          </button>
          <div className={`drop menu notes ${open === 'notes' ? 'open' : ''}`}>
            <div style={{ padding: '6px 10px', fontWeight: 700 }}>Notifications</div>
            {!user ? (
              <div className="note">
                <span>
                  <Link href="/login">Log in</Link> to see likes, comments and new followers.
                </span>
              </div>
            ) : notes === null ? (
              <div className="note muted">Loading…</div>
            ) : notes.length === 0 ? (
              <div className="note muted">
                Nothing yet. When people like or reply to your posts, or follow you, it shows up here.
              </div>
            ) : (
              notes.map((n) => (
                <Link key={n.id} href={n.href || '/community'} className={`note ${n.unread ? 'unread' : ''}`}>
                  {n.actor ? (
                    <Avatar name={n.actor.name} image={n.actor.image} username={n.actor.username} size={34} />
                  ) : (
                    <span className="nicon" style={{ width: 34, height: 34 }}>
                      <Icon name={n.icon} />
                    </span>
                  )}
                  <span>
                    <b>{n.who}</b> {n.text}
                    {n.subject && <> “{n.subject}”</>}
                    <br />
                    <small suppressHydrationWarning>{ago(n.createdAt)}</small>
                  </span>
                </Link>
              ))
            )}
            {user && (
              <div className="notes-foot">
                <Link href="/notifications">See all notifications</Link>
                <Link href="/community">Community</Link>
              </div>
            )}
          </div>
          <div className={`drop menu ${open === 'me' ? 'open' : ''}`}>
            {user ? (
              <>
                <div style={{ padding: '6px 12px 10px' }}>
                  <b>{user.name}</b>
                  <small style={{ display: 'block', color: 'var(--muted)' }}>@{user.username}</small>
                </div>
                <Link href="/profile">
                  <Icon name="user" /> My Profile
                </Link>
                <Link href="/playlists">
                  <Icon name="play" /> My Playlists
                </Link>
                <Link href="/for-you">
                  <Icon name="heart" /> For You
                </Link>
                <Link href="/quiz">
                  <Icon name="sparkle" /> Discover Your Story Vibe
                </Link>
                {user.role === 'ADMIN' && (
                  <Link href="/admin">
                    <Icon name="gear" /> Admin
                  </Link>
                )}
                {user.role === 'MODERATOR' && (
                  <Link href="/admin/reports">
                    <Icon name="eyeoff" /> Reports
                  </Link>
                )}
                <Link href="/notifications">
                  <Icon name="bell" /> Notifications
                </Link>
                <form action={signOutAction}>
                  <button type="submit">
                    <Icon name="logout" /> Sign out
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Icon name="login" /> Log in
                </Link>
                <Link href="/signup">
                  <Icon name="user" /> Create an account
                </Link>
                <Link href="/quiz">
                  <Icon name="sparkle" /> Discover Your Story Vibe
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
