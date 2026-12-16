import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import BookVsScreen from '@/components/home/BookVsScreen';
import { getCurrentUser } from '@/lib/session';
import { adaptationPairs } from '@/services/catalog';
import { matchups } from '@/services/screen-votes';

export const metadata = {
  title: 'Book vs Screen',
  description:
    'Which did it better: the book or the adaptation? Vote, and see how people who’ve done both decided.',
};
export const dynamic = 'force-dynamic';

const SORTS = [
  ['popular', 'Most votes'],
  ['close', 'Closest calls'],
  ['new', 'Newest'],
];

export default async function BookVsScreenPage({ searchParams }) {
  const [user, pairs, sp] = await Promise.all([getCurrentUser(), adaptationPairs(), searchParams]);
  const sort = SORTS.some(([k]) => k === sp.sort) ? sp.sort : 'popular';
  let list = await matchups(pairs, user?.id);
  const total = (m) => m.tally.book + m.tally.screen;
  if (sort === 'popular') list = [...list].sort((a, b) => total(b) - total(a));
  if (sort === 'close')
    list = [...list]
      .filter((m) => total(m) > 0)
      .sort(
        (a, b) =>
          Math.abs(a.tally.book - a.tally.screen) / total(a) -
          Math.abs(b.tally.book - b.tally.screen) / total(b),
      );
  if (sort === 'new') list = [...list].reverse();
  const votes = list.reduce((n, m) => n + total(m), 0);
  return (
    <div className="wrap bvspage">
      <section className="bvshead">
        <h1 className="pagetitle">
          <Icon name="film" /> Book vs Screen
        </h1>
        <p className="sub">
          Which did it better? Pick a side. Anyone can vote, and each matchup also shows how the vote splits
          among people who’ve logged both the book and the adaptation as finished, the verdict that matters
          most.
        </p>
        <p className="muted small">
          {pairs.length} matchups · {votes} vote{votes === 1 ? '' : 's'} so far
          {!user && (
            <>
              {' '}
              · <Link href="/login?callbackUrl=/book-vs-screen">Log in to vote</Link>
            </>
          )}
        </p>
      </section>
      <div className="tabs" role="tablist" aria-label="Sort matchups">
        {SORTS.map(([k, label]) => (
          <Link
            key={k}
            className={`pill ${sort === k ? 'on' : ''}`}
            href={k === 'popular' ? '/book-vs-screen' : `/book-vs-screen?sort=${k}`}
            aria-current={sort === k ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </div>
      {list.length ? (
        <BookVsScreen matchups={list} signedIn={Boolean(user)} returnTo="/book-vs-screen" />
      ) : (
        <p className="muted empty">No votes yet, so nothing is close. Be the first to vote!</p>
      )}
      <SectionHead
        title="Settle it with the community"
        icon="msg"
        href="/community?tag=Book%20vs%20Screen"
        linkText="Book vs Screen posts"
      />
    </div>
  );
}
