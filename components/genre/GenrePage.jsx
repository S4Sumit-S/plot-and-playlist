import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '../Icon';
import TitleCard from '../TitleCard';
import RowSection from '../RowSection';
import FeatureStrip from '../FeatureStrip';
import GenrePills from './GenrePills';
import RegionSwitch from './RegionSwitch';
import { TrackOnMount } from '../analytics/Track';
import {
  SECTIONS,
  DESCRIPTIONS,
  genreKeys,
  themeFor,
  themeVars,
  bannerVars,
  regionOf,
  regionQuery,
} from '@/lib/genres';
import { allTitles, adaptationPairs, best, shuffle, hasGenre, isBook, isScreen } from '@/services/catalog';

/** Shared layout for every genre tab on Books and Movies & Series. */
/** How many titles "View All" shows at a time. */
export const PAGE_SIZE = 48;

export default async function GenrePage({ section, genre, showAll, count = PAGE_SIZE, region: rawRegion }) {
  const cfg = SECTIONS[section];
  const entry = cfg?.genres.find(([g]) => g === genre);
  if (!entry) notFound();
  const label = entry[1];
  const theme = themeFor(genre);
  const keys = genreKeys(section, genre);

  const [titles, pairs] = await Promise.all([allTitles(), adaptationPairs()]);
  // Movies & Series: Hollywood (not Indian) or Bollywood (tagged "indian").
  const regional = section === 'movies';
  const region = regional ? regionOf(rawRegion) : null;
  const tabGenres = new Set(cfg.genres.map(([g]) => g));
  const desi = hasGenre('indian');
  const inGenre = (t) =>
    hasGenre(...keys)(t) ||
    // An Indian title with no other tab genre still needs a home: it shows under Drama.
    (regional && genre === 'drama' && desi(t) && !t.genres.some((g) => tabGenres.has(g)));
  const screenGenre = titles.filter((t) => cfg.types.includes(t.type) && inGenre(t));
  const counts = regional
    ? { bollywood: screenGenre.filter(desi).length, hollywood: screenGenre.filter((t) => !desi(t)).length }
    : null;
  const list = !regional
    ? screenGenre
    : screenGenre.filter((t) => (region === 'bollywood' ? desi(t) : !desi(t)));
  const rq = regionQuery(region); // "?region=bollywood" or ""
  const rqAnd = regionQuery(region, '&');
  const limit = Math.min(Math.max(PAGE_SIZE, Number(count) || PAGE_SIZE), list.length || PAGE_SIZE);
  const shown = showAll ? list.slice(0, limit) : list.slice(0, 6);
  const left = showAll ? list.length - shown.length : 0;

  // Extra rows
  const seed = label.length * 13 + section.length;
  const top6 = new Set(best(list, 6).map((t) => t.id));
  const pairIds = new Set(pairs.flatMap(([a, b]) => [a.id, b.id]));
  const adapted = list.filter((t) => pairIds.has(t.id));
  const otherSection = section === 'books' ? 'movies' : 'books';
  const otherKeys =
    section === 'movies' && genre === 'documentary'
      ? ['nonfiction']
      : section === 'movies' && genre === 'action'
        ? ['thriller']
        : keys;
  const other = titles.filter(
    (t) =>
      (section === 'books' ? isScreen(t) : isBook(t)) &&
      hasGenre(...otherKeys)(t) &&
      (region === 'bollywood' ? desi(t) : true),
  );
  const otherHasTab = SECTIONS[otherSection].genres.some(([g]) => g === genre);

  const flourish =
    theme.flourish === 'claw' ? (
      <span className="flo" style={{ fontFamily: 'var(--sans)', fontSize: '.8em', letterSpacing: '-.08em' }}>
        {'//'}
      </span>
    ) : (
      <span className="flo">
        <Icon name={theme.flourish} />
      </span>
    );
  const sectionIcon = section === 'books' ? 'book' : 'film';
  const lower = label.toLowerCase();

  return (
    <section className={`genre ${theme.dark ? 'dk' : 'lt'}`} style={themeVars(genre)}>
      <TrackOnMount event="genre_select" params={{ section, genre, region: region || undefined }} />
      <div className="bg" key={genre} style={bannerVars(genre, section === 'books')} />
      <div className="wrap">
        <nav className="crumb" aria-label="Breadcrumb">
          <Link href="/" aria-label="Home">
            <Icon name="home" />
          </Link>
          / <Link href={`/${section}${rq}`}>{cfg.label}</Link> /{' '}
          <b style={{ fontWeight: 500 }}>{region === 'bollywood' ? `Bollywood ${label}` : label}</b>
        </nav>
        <div className="gh">
          <Icon name={sectionIcon} className="gi" />
          <div>
            <h1>
              {label} {flourish}
            </h1>
            <p>
              {DESCRIPTIONS[genre]?.[section] ||
                `The best ${lower} ${cfg.noun}, hand-picked by our community.`}
            </p>
          </div>
        </div>

        <GenrePills section={section} genres={cfg.genres} active={genre} query={rq} />
        {regional && <RegionSwitch section={section} genre={genre} region={region} counts={counts} />}

        <div className="sec-head">
          <h2 className="h2" style={{ fontSize: 32 }}>
            Top Picks for You
          </h2>
          <span className="sp" />
          {list.length > 6 && (
            <Link
              className="link"
              scroll={false}
              href={showAll ? `/${section}/${genre}${rq}` : `/${section}/${genre}?view=all${rqAnd}`}
            >
              {showAll ? 'Show Less' : `View All (${list.length})`} <Icon name="arrowR" />
            </Link>
          )}
        </div>
        <div className="cards">
          {shown.length ? (
            shown.map((t) => <TitleCard key={t.id} title={t} />)
          ) : (
            <p className="gempty">
              {region === 'bollywood'
                ? `No Bollywood ${lower} ${cfg.noun} in the library yet.`
                : `No ${cfg.noun} in this genre yet.`}
            </p>
          )}
        </div>
        {left > 0 && (
          <div className="more-row">
            <Link
              className="btn more-btn"
              scroll={false}
              href={`/${section}/${genre}?view=all&n=${shown.length + PAGE_SIZE}${rqAnd}`}
            >
              Show {Math.min(left, PAGE_SIZE)} more <span className="more-left">({left} left)</span>
            </Link>
          </div>
        )}

        {list.length > 6 && (
          <>
            <RowSection
              title={`Trending in ${label}`}
              icon="trend"
              items={shuffle(list, seed).slice(0, 16)}
            />
            <RowSection title="Highest Rated" icon="star" items={best(list, 16)} />
          </>
        )}
        {adapted.length >= 3 && (
          <RowSection
            title={section === 'books' ? 'Also on Screen' : 'Based on a Book'}
            icon="film"
            items={best(adapted, 16)}
          />
        )}
        {other.length >= 4 && (
          <RowSection
            title={section === 'books' ? `${label} on Screen` : `${label} Books`}
            icon={section === 'books' ? 'tv' : 'book'}
            items={best(other, 16)}
            href={`/${otherSection}${otherHasTab ? `/${genre}` : ''}`}
            linkText={section === 'books' ? 'Browse Screen' : 'Browse Books'}
          />
        )}
        {list.length > 10 && (
          <RowSection
            title="Hidden Gems"
            icon="sparkle"
            items={shuffle(
              list.filter((t) => !top6.has(t.id)),
              seed + 5,
            ).slice(0, 14)}
          />
        )}

        <FeatureStrip
          items={[
            {
              icon: 'layers',
              label: section === 'books' ? 'Create a Reading List' : 'Create a Playlist',
              sub: `Curate your own ${lower} list`,
            },
            { icon: 'sparkle', label: 'Get Personalised Picks', sub: 'Based on your reading mood' },
            {
              icon: 'users',
              label: `Join the ${section === 'books' ? 'Discussion' : 'Conversation'}`,
              sub: 'Share theories & reviews',
            },
            {
              icon: sectionIcon,
              label: `Discover Similar ${section === 'books' ? 'Reads' : 'Titles'}`,
              sub: `More ${lower} ${cfg.noun} for you`,
            },
          ]}
        />
      </div>
    </section>
  );
}
