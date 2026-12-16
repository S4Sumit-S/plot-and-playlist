import { cache } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Cover from '@/components/Cover';
import Icon from '@/components/Icon';
import RowSection from '@/components/RowSection';
import {
  getTitleDetail,
  similarTitles,
  moreByCreator,
  adaptationPairs,
  GENRE_LABELS,
} from '@/services/catalog';
import { headers } from 'next/headers';
import WhereTo from '@/components/title/WhereTo';
import { RecoList, TrackOnMount } from '@/components/analytics/Track';
import { typeOf } from '@/lib/analytics';
import BookVsScreen from '@/components/home/BookVsScreen';
import EventRow from '@/components/events/EventRow';
import { matchups } from '@/services/screen-votes';
import { listEvents } from '@/services/events';
import { themeFor, themeVars, bannerVars, genreHref } from '@/lib/genres';
import Avatar from '@/components/Avatar';
import Stars from '@/components/Stars';
import ShelfControl from '@/components/library/ShelfControl';
import ReviewPanel from '@/components/library/ReviewPanel';
import Spoiler from '@/components/library/Spoiler';
import { getCurrentUser } from '@/lib/session';
import { getShelfEntry, getUserReview, titleCommunity } from '@/services/library';
import { listPosts } from '@/services/community';
import { playlistsForTitle, playlistsWithTitle } from '@/services/playlists';
import AddToPlaylist from '@/components/playlists/AddToPlaylist';
import PlaylistCard from '@/components/PlaylistCard';
import SectionHead from '@/components/SectionHead';

const describe = (t) =>
  t.synopsis?.slice(0, 200) ||
  `${t.title} ${t.type === 'Book' ? 'by' : '—'} ${t.creator}. Discover, rate and discuss it on The Plot & Playlist.`;

// The page and its <title> both need the title; look it up once per request.
const loadTitle = cache((slug) => getTitleDetail(slug));

export async function generateMetadata({ params }) {
  const t = await loadTitle((await params).slug);
  if (!t) return { title: 'Not found' };
  const title = `${t.title} (${t.type}${t.year ? `, ${t.year}` : ''})`;
  return {
    title,
    description: describe(t),
    openGraph: {
      title,
      description: describe(t),
      type: t.type === 'Book' ? 'book' : 'video.movie',
      images: t.coverUrl ? [{ url: t.coverUrl }] : ['/img/logo.png'],
    },
    twitter: { card: t.coverUrl ? 'summary_large_image' : 'summary', title, description: describe(t) },
  };
}

function MiniLink({ t, label }) {
  return (
    <Link className="adapt" href={`/title/${t.slug}`}>
      <span className="adapt-cov">
        <Cover title={t} small />
      </span>
      <span>
        <small>{label}</small>
        <b>{t.title}</b>
        <small>
          {t.type} · {t.creator}
        </small>
      </span>
      <Icon name="arrowR" />
    </Link>
  );
}

export default async function TitlePage({ params }) {
  const [t, user] = await Promise.all([loadTitle((await params).slug), getCurrentUser()]);
  if (!t) notFound();
  const viewer = user ? { id: user.id, role: user.role } : null;
  const [similar, byCreator, community, entry, mine, myPlaylists, inPlaylists, talk, pairs, events, hdrs] =
    await Promise.all([
      similarTitles(t, 12),
      moreByCreator(t),
      titleCommunity(t.id),
      user ? getShelfEntry(user.id, t.id) : null,
      user ? getUserReview(user.id, t.id) : null,
      user ? playlistsForTitle(user.id, t.id) : [],
      playlistsWithTitle(t.id, 4),
      listPosts({ viewer, titleId: t.id, tab: 'latest', limit: 4 }),
      adaptationPairs().then((all) => all.filter(([b, s]) => b.id === t.id || s.id === t.id)),
      listEvents({ viewer, titleId: t.id, limit: 3 }),
      headers(),
    ]);
  const votes = pairs.length ? await matchups(pairs.slice(0, 3), user?.id) : [];
  const TYPE = { Book: 'BOOK', Movie: 'MOVIE', Series: 'SERIES' }[t.type];
  const loginHref = `/login?callbackUrl=${encodeURIComponent(`/title/${t.slug}`)}`;
  const plainEntry = entry && {
    status: entry.status,
    progress: entry.progress,
    progressOf: entry.progressOf,
    favourite: entry.favourite,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
  };
  const maxDist = Math.max(1, ...community.distribution);
  const theme = themeFor(t.genres[0]);
  const section =
    t.type === 'Book' ? { href: '/books', label: 'Books' } : { href: '/movies', label: 'Movies & Series' };
  const outOf = t.type === 'Book' ? 5 : 10;
  const stars = Math.round((t.rating / outOf) * 5 * 2) / 2;

  return (
    <section className={`genre ${theme.dark ? 'dk' : 'lt'}`} style={themeVars(t.genres[0])}>
      <TrackOnMount
        event="view_item"
        params={{
          content_type: typeOf(t.type),
          item_id: t.slug,
          genre: t.genres[0],
          region: t.type === 'Book' ? undefined : t.genres.includes('indian') ? 'bollywood' : 'hollywood',
        }}
      />
      <div className="bg" style={bannerVars(t.genres[0], t.type === 'Book')} />
      <div className="wrap">
        <nav className="crumb" aria-label="Breadcrumb">
          <Link href="/" aria-label="Home">
            <Icon name="home" />
          </Link>
          / <Link href={section.href}>{section.label}</Link> /{' '}
          <Link href={genreHref(t.genres[0], t)}>{GENRE_LABELS[t.genres[0]]}</Link> /{' '}
          <b style={{ fontWeight: 500 }}>{t.title}</b>
        </nav>

        <div className="tdetail">
          <div className="tcover">
            <Cover title={t} />
          </div>
          <div className="tinfo2">
            <span className="tbadge">
              <Icon name={t.type === 'Book' ? 'book' : t.type === 'Series' ? 'tv' : 'film'} /> {t.type}
            </span>
            <h1>{t.title}</h1>
            <div className="tby">
              {t.type === 'Book' ? 'by ' : ''}
              {t.creator}
              {t.year ? ` · ${t.year}` : ''}
            </div>
            <div className="trate" aria-label={`Rated ${t.rating.toFixed(1)} out of ${outOf}`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Icon
                  key={i}
                  name="star"
                  className={i <= stars ? 'star' : i - 0.5 === stars ? 'star half' : 'star off'}
                />
              ))}
              <b>{t.rating.toFixed(1)}</b> / {outOf}
              {t.imdbRating != null && (
                <a
                  className="imdb"
                  href={t.imdbId ? `https://www.imdb.com/title/${t.imdbId}/` : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="IMDb rating"
                >
                  <b>IMDb</b> {t.imdbRating.toFixed(1)}
                </a>
              )}
            </div>
            <div className="tgenres">
              {t.genres.map((g) => (
                <Link key={g} className="pill" href={genreHref(g, t)}>
                  {GENRE_LABELS[g]}
                </Link>
              ))}
            </div>
            <p className="tsyn">
              {t.synopsis?.trim() || <span style={{ opacity: 0.75 }}>No synopsis yet.</span>}
            </p>
            <div className="tactions">
              <ShelfControl
                titleId={t.id}
                slug={t.slug}
                type={TYPE}
                initial={plainEntry}
                signedIn={Boolean(user)}
                loginHref={loginHref}
              >
                {user && <AddToPlaylist titleId={t.id} titleName={t.title} playlists={myPlaylists} />}
              </ShelfControl>
            </div>
            {(t.adaptations.length > 0 || t.basedOn.length > 0) && (
              <div className="adapts">
                {t.adaptations.map((a) => (
                  <MiniLink key={a.id} t={a} label={`Adapted as a ${a.type.toLowerCase()}`} />
                ))}
                {t.basedOn.map((b) => (
                  <MiniLink key={b.id} t={b} label="Based on the book" />
                ))}
              </div>
            )}
          </div>
        </div>

        <section className="tcomm" id="reviews">
          <div className="tcomm-left">
            <h2 className="h2">Ratings &amp; Reviews</h2>
            {community.count ? (
              <div className="cavg">
                <b>{community.average.toFixed(1)}</b>
                <div>
                  <Stars value={community.average} size={20} />
                  <small>
                    {community.count} rating{community.count === 1 ? '' : 's'} on The Plot &amp; Playlist
                  </small>
                </div>
              </div>
            ) : (
              <p className="tsoon">No ratings yet. Be the first!</p>
            )}
            {community.count > 0 && (
              <div className="dist" aria-label="How people rated it">
                {[5, 4, 3, 2, 1].map((n) => (
                  <div key={n} className="distrow">
                    <span>{n}★</span>
                    <span className="distbar">
                      <i style={{ width: `${(community.distribution[n - 1] / maxDist) * 100}%` }} />
                    </span>
                    <small>{community.distribution[n - 1]}</small>
                  </div>
                ))}
              </div>
            )}
            <ReviewPanel
              titleId={t.id}
              type={t.type}
              initial={mine && { rating: mine.rating, body: mine.body, spoiler: mine.spoiler }}
              signedIn={Boolean(user)}
              loginHref={loginHref}
            />
          </div>
          <div className="tcomm-right">
            {community.reviews.length ? (
              community.reviews.map((r) => (
                <article key={r.id} className="rv">
                  <div className="rv-head">
                    <Avatar name={r.name} image={r.image} username={r.username} size={36} />
                    <div>
                      <Link className="rv-name" href={`/u/${r.username}`}>
                        {r.name || r.username}
                      </Link>
                      <div className="rv-meta">
                        <Stars value={r.rating} size={13} />{' '}
                        {r.updatedAt.toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </div>
                  </div>
                  {r.spoiler ? <Spoiler>{r.body}</Spoiler> : <p className="rv-body">{r.body}</p>}
                </article>
              ))
            ) : (
              <p className="tsoon" style={{ padding: '10px 4px' }}>
                No written reviews yet.
              </p>
            )}
          </div>
        </section>

        <div className={`tplus ${votes.length ? '' : 'solo'}`}>
          <WhereTo title={t} country={hdrs.get('x-vercel-ip-country') || ''} />
          {votes.length > 0 && (
            <section className="panel box tbvs" aria-labelledby="bvs-h">
              <h2 id="bvs-h" className="h2">
                <Icon name="film" /> Book vs Screen
              </h2>
              <BookVsScreen matchups={votes} signedIn={Boolean(user)} returnTo={`/title/${t.slug}`} />
              <Link href="/book-vs-screen" className="talklink small">
                More matchups <Icon name="arrowR" />
              </Link>
            </section>
          )}
          {events.length > 0 && (
            <section className="panel box tevents" aria-labelledby="tev-h">
              <h2 id="tev-h" className="h2">
                <Icon name="cal" /> Upcoming events
              </h2>
              {events.map((e) => (
                <EventRow key={e.id} e={e} rsvp={Boolean(user)} />
              ))}
            </section>
          )}
        </div>

        <section style={{ marginTop: 30 }} aria-labelledby="talk-h">
          <SectionHead
            id="talk-h"
            title="Discussions"
            icon="msg"
            href={user ? `/community?title=${t.slug}` : loginHref}
            linkText={user ? 'Start a discussion' : 'Log in to join in'}
          />
          {talk.posts.length === 0 ? (
            <div className="panel box muted">
              No one has started a discussion about {t.title} yet.{' '}
              {user ? (
                <Link href={`/community?title=${t.slug}`} className="talklink">
                  Be the first!
                </Link>
              ) : (
                'Members can start one in the Community.'
              )}
            </div>
          ) : !user ? (
            <div className="panel box muted">
              {talk.posts.length}
              {talk.more ? '+' : ''} discussion{talk.posts.length === 1 ? '' : 's'} about {t.title} in the
              Community.{' '}
              <Link href={loginHref} className="talklink">
                Log in to read them
              </Link>
            </div>
          ) : (
            <div className="panel box">
              <ol className="poplist">
                {talk.posts.map((p) => (
                  <li key={p.id}>
                    <Link href={`/community/p/${p.id}`}>
                      <b>{p.heading}</b>
                      <small>
                        {p.author.name || p.author.username} · <Icon name="heart" /> {p.likes} ·{' '}
                        <Icon name="msg" /> {p.comments}
                      </small>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        <RecoList list="more_like_this" count={similar.length}>
          <RowSection
            title="More like this"
            icon="sparkle"
            items={similar}
            href={genreHref(t.genres[0], t)}
            linkText={`More ${GENRE_LABELS[t.genres[0]]}`}
          />
        </RecoList>
        {byCreator.length >= 1 && (
          <RowSection title={`More from ${t.creator}`} icon="user" items={byCreator} />
        )}
        {inPlaylists.length > 0 && (
          <section style={{ marginTop: 30 }}>
            <SectionHead
              title="On these playlists"
              icon="play"
              href="/playlists?tab=featured"
              linkText="All playlists"
            />
            <div className="pl-grid">
              {inPlaylists.map((p) => (
                <PlaylistCard key={p.id} playlist={p} showOwner />
              ))}
            </div>
          </section>
        )}
        <div style={{ height: 30 }} />
      </div>
    </section>
  );
}
