import Link from 'next/link';
import Icon from '@/components/Icon';
import Cover from '@/components/Cover';
import FeatureStrip from '@/components/FeatureStrip';
import SectionHead from '@/components/SectionHead';
import RowSection from '@/components/RowSection';
import PlaylistCard from '@/components/PlaylistCard';
import ForYouPrompt from '@/components/ForYouPrompt';
import { recommendFor } from '@/services/recommend';
import TrendingRow from '@/components/home/TrendingRow';
import BookVsScreen from '@/components/home/BookVsScreen';
import { getCurrentUser } from '@/lib/session';
import {
  allTitles,
  best,
  shuffle,
  score,
  isBook,
  findByNames,
  adaptationPairs,
  GENRE_LABELS,
} from '@/services/catalog';
import { genreHref } from '@/lib/genres';
import { featuredPlaylists, starterPlaylist } from '@/services/content';
import { listPosts } from '@/services/community';
import Avatar from '@/components/Avatar';
import { matchups } from '@/services/screen-votes';
import { RecoList } from '@/components/analytics/Track';

const GENRE_TILES = [
  'romance',
  'thriller',
  'horror',
  'mystery',
  'fantasy',
  'scifi',
  'drama',
  'classics',
  'nonfiction',
  'comedy',
];
const sceneFor = (g) => (g === 'romance' ? 'romcom' : g);

const TRENDING = [
  'Atomic Habits',
  'Dune: Part Two',
  'Before Sunrise',
  'Percy Jackson and the Olympians',
  'The Silent Patient',
  'Fleabag',
  'The Seven Husbands of Evelyn Hugo',
  'Stranger Things',
  'Severance',
  'Fourth Wing',
  'Panchayat',
  'Oppenheimer',
  'Project Hail Mary',
  'Knives Out',
  'The Bear',
  'Six of Crows',
  'Past Lives',
  'The Last of Us',
  'The Housemaid',
  'Ted Lasso',
  'Normal People@Book',
  'Everything Everywhere All at Once',
  'Tomorrow, and Tomorrow, and Tomorrow',
  'Arcane',
];

export default async function HomePage() {
  const [user, titles] = await Promise.all([getCurrentUser(), allTitles()]);
  const top10 = shuffle(best(titles, 40), 11).slice(0, 10);
  const [playlists, trending, pairs, desi, forYou, buzz] = await Promise.all([
    featuredPlaylists(8),
    findByNames(...TRENDING),
    adaptationPairs(),
    starterPlaylist('starter:p11'),
    user
      ? recommendFor(user.id, { limit: 14 }).then((r) => (r.taste.signals ? r.picks.map((p) => p.title) : []))
      : [],
    // Popular recent posts (only ones with some activity, so the home page never shows an empty shell)
    listPosts({ tab: 'trending', limit: 6 }).then((r) =>
      r.posts.filter((p) => p.likes + p.comments > 0).slice(0, 3),
    ),
  ]);
  const genreCount = (g) => titles.filter((t) => t.genres.includes(g)).length;

  return (
    <div className="home">
      <section className="hero home-hero">
        <div className="bg" style={{ backgroundImage: 'url(/img/home.jpg)' }} />
        <div className="in">
          <h1>
            Discover Your
            <br />
            Next <em className="uline">Story</em>
          </h1>
          <p className="sub">
            Books, movies and series—curated, recommended and discussed by a community that loves stories as
            much as you do.
          </p>
          <div style={{ display: 'flex', gap: 18, marginTop: 30, flexWrap: 'wrap' }}>
            <Link className="btn btn-p" href="/books">
              Explore Books <Icon name="arrowR" />
            </Link>
            <Link className="btn btn-o" href="/movies">
              Explore Movies &amp; Series <Icon name="arrowR" />
            </Link>
          </div>
        </div>
      </section>

      <FeatureStrip
        items={[
          { icon: 'book', label: 'Personalised\nRecommendations' },
          { icon: 'users', label: 'A Community of\nStory Lovers' },
          { icon: 'layers', label: 'Curated Playlists\nfor Every Mood' },
          { icon: 'sparkle', label: 'Discover\nHidden Gems' },
          { icon: 'film', label: 'Books-to-Screen\nComparisons' },
        ]}
      />

      <div className="wrap">
        {user &&
          (forYou.length ? (
            <RecoList list="home_for_you" count={forYou.length}>
              <RowSection
                title={`Picked for you, ${(user.name || '').split(' ')[0] || 'reader'}`}
                icon="heart"
                items={forYou}
                href="/for-you"
                linkText="See all picks"
              />
            </RecoList>
          ) : (
            <div style={{ marginTop: 34 }}>
              <ForYouPrompt signedIn />
            </div>
          ))}
        <TrendingRow items={trending} />

        <SectionHead title="Browse by Genre" icon="compass" href="/books" linkText="All Books" />
        <div className="gtiles">
          {GENRE_TILES.map((g) => (
            <Link
              key={g}
              className="gtile"
              href={genreHref(g)}
              style={{ backgroundImage: `url(/img/${sceneFor(g)}.jpg)` }}
            >
              <span>{GENRE_LABELS[g]}</span>
              <small>{genreCount(g)} titles</small>
            </Link>
          ))}
        </div>

        <SectionHead title="Top 10 This Week" icon="trophy" />
        <div className="top10">
          {top10.map((t, i) => (
            <Link key={t.id} className="t10" href={`/title/${t.slug}`} prefetch={false}>
              <span className="num">{i + 1}</span>
              <div className="tcov">
                <Cover title={t} small />
              </div>
              <div className="tinfo">
                <b>{t.title}</b>
                <small>
                  {t.type} · {GENRE_LABELS[t.genres[0]]}
                </small>
                <small>
                  <Icon name="star" className="star" /> {t.rating.toFixed(1)}
                </small>
              </div>
            </Link>
          ))}
        </div>

        <RowSection
          title="Must-Read Books"
          icon="book"
          href="/books"
          items={best(titles.filter(isBook), 18)}
        />
        <RowSection
          title="Binge-Worthy Series"
          icon="tv"
          href="/movies"
          items={best(
            titles.filter((t) => t.type === 'Series'),
            18,
          )}
        />
        <RowSection
          title="Must-See Movies"
          icon="film"
          href="/movies"
          items={best(
            titles.filter((t) => t.type === 'Movie'),
            18,
          )}
        />

        <SectionHead
          title="Books → Screen: Which Did It Better?"
          icon="film"
          href="/book-vs-screen"
          linkText="All matchups"
        />
        <BookVsScreen matchups={await matchups(pairs.slice(0, 6), user?.id)} signedIn={Boolean(user)} />

        <RowSection
          title="Desi Favourites"
          icon="sparkle"
          href={desi.id ? `/playlists/${desi.id}` : '/playlists'}
          linkText="See Playlist"
          items={desi.titles}
        />

        <SectionHead title="Featured Playlists" icon="play" href="/playlists" linkText="All Playlists" />
        <div className="pl-grid">
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </div>

        <RowSection
          title="Hidden Gems"
          icon="sparkle"
          items={shuffle(
            titles.filter((t) => score(t) < 0.82 && score(t) > 0.74),
            3,
          ).slice(0, 16)}
        />

        <SectionHead title="Community Buzz" icon="msg" href="/community" linkText="Join the Conversation" />
        <div className="buzz">
          {buzz.map((p) => (
            <Link key={p.id} className="panel bz" href={`/community/p/${p.id}`}>
              <div className="hd">
                <Avatar name={p.author.name} image={p.author.image} username={p.author.username} />
                <b>{p.author.name || p.author.username}</b>
                <span className="tagp">{p.tag}</span>
              </div>
              <h4>{p.heading}</h4>
              {p.body && (
                <p className="pbody">{p.spoiler ? 'Contains spoilers: open the post to read.' : p.body}</p>
              )}
              <small>
                <Icon name="heart" /> {p.likes} · <Icon name="msg" /> {p.comments}
              </small>
            </Link>
          ))}
          {buzz.length < 3 && (
            <Link className="panel bz bz-cta" href="/community?compose=1">
              <div className="hd">
                <Icon name="msg" />
                <b>Your turn</b>
              </div>
              <h4>{buzz.length ? 'Join the conversation' : 'Start the first discussion'}</h4>
              <p>Share a theory, a recommendation or a hot take, and see who agrees.</p>
              <small>
                Go to the Community <Icon name="arrowR" />
              </small>
            </Link>
          )}
        </div>

        <div className="vibe-cta">
          <div className="panel dark">
            <h3>Not sure what to read or watch next?</h3>
            <p style={{ opacity: 0.9 }}>
              Answer six quick questions and we&apos;ll find stories that match your vibe.
            </p>
            <div>
              <Link className="btn btn-l" href="/quiz">
                Discover Your Story Vibe <Icon name="sparkle" />
              </Link>
            </div>
          </div>
          <div className="panel">
            <h3 style={{ color: 'var(--wine)' }}>Join the Plot &amp; Playlist crowd</h3>
            <p>Save favourites, build playlists and swap theories with 24K+ story lovers.</p>
            <div>
              {user ? (
                <Link className="btn btn-p" href="/community">
                  Go to Community <Icon name="arrowR" />
                </Link>
              ) : (
                <Link className="btn btn-p" href="/signup">
                  Sign up — it&apos;s free <Icon name="arrowR" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
