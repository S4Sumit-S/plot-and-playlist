'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Cover from '../Cover';
import Icon from '../Icon';
import { screenVoteAction } from '@/app/community/actions';

const EMPTY = { book: 0, screen: 0, bothBook: 0, bothScreen: 0, mine: null, doneBoth: false };
const pctOf = (a, b) => (a + b ? Math.round((a / (a + b)) * 100) : 50);
/** Below this many people who've done both, the "done both" split isn't shown (too few to mean much). */
const MIN_BOTH = 3;

function Matchup({ m, signedIn, returnTo }) {
  const router = useRouter();
  const [tally, setTally] = useState(m.tally || EMPTY);
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const total = tally.book + tally.screen;
  const pct = pctOf(tally.book, tally.screen);
  const both = tally.bothBook + tally.bothScreen;
  const bothPct = pctOf(tally.bothBook, tally.bothScreen);

  const vote = (side) => {
    if (!signedIn) return router.push(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
    const next = tally.mine === side ? null : side; // tapping your vote again takes it back
    const prev = tally;
    // Show it straight away; the server's count replaces this a moment later.
    const t = { ...tally, mine: next };
    if (prev.mine === 'BOOK') t.book--;
    if (prev.mine === 'SCREEN') t.screen--;
    if (prev.mine === 'BOOK' && prev.doneBoth) t.bothBook--;
    if (prev.mine === 'SCREEN' && prev.doneBoth) t.bothScreen--;
    if (next === 'BOOK') t.book++;
    if (next === 'SCREEN') t.screen++;
    if (next === 'BOOK' && prev.doneBoth) t.bothBook++;
    if (next === 'SCREEN' && prev.doneBoth) t.bothScreen++;
    setTally(t);
    setError(null);
    start(async () => {
      const r = await screenVoteAction(m.linkId, next);
      if (r?.signIn) return router.push(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
      if (r?.error) {
        setTally(prev);
        return setError(r.error);
      }
      setTally(r.tally);
    });
  };

  return (
    <div className="pair panel">
      <div className="pc">
        <Link href={`/title/${m.book.slug}`} prefetch={false} aria-label={`${m.book.title} (book)`}>
          <Cover title={m.book} small />
        </Link>
        <span className="vs">vs</span>
        <Link
          href={`/title/${m.screen.slug}`}
          prefetch={false}
          aria-label={`${m.screen.title} (${m.screen.type})`}
        >
          <Cover title={m.screen} small />
        </Link>
      </div>
      <b className="pt">{m.book.title}</b>
      <small>
        {m.book.creator} · {m.screen.type} {m.screen.year}
      </small>
      <div className={`vbar ${total ? '' : 'none'}`} aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="vrow" role="group" aria-label={`Which did it better: ${m.book.title}?`}>
        <button
          type="button"
          className={tally.mine === 'BOOK' ? 'on' : ''}
          aria-pressed={tally.mine === 'BOOK'}
          disabled={pending}
          onClick={() => vote('BOOK')}
        >
          <Icon name="book" /> Book {total ? `${pct}%` : ''}
        </button>
        <button
          type="button"
          className={tally.mine === 'SCREEN' ? 'on' : ''}
          aria-pressed={tally.mine === 'SCREEN'}
          disabled={pending}
          onClick={() => vote('SCREEN')}
        >
          <Icon name="film" /> Screen {total ? `${100 - pct}%` : ''}
        </button>
      </div>
      <small className="vnote">
        {total ? `${total} vote${total === 1 ? '' : 's'}` : 'No votes yet. Be the first!'}
        {both >= MIN_BOTH ? (
          <span className="vboth">
            <Icon name="check" /> Read &amp; watched both: Book {bothPct}% · Screen {100 - bothPct}% ({both})
          </span>
        ) : total > 0 ? (
          <span className="vboth muted">Not enough people have read and watched both yet.</span>
        ) : null}
        {tally.mine && tally.doneBoth && (
          <span className="vboth you">You’ve done both, so your vote counts there too.</span>
        )}
      </small>
      {error && (
        <small className="err" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

/** Book-vs-adaptation voting cards. Votes are saved; results show the split among people who've done both. */
export default function BookVsScreen({ matchups, signedIn, returnTo = '/' }) {
  return (
    <div className="pairs">
      {matchups.map((m) => (
        <Matchup key={m.linkId} m={m} signedIn={signedIn} returnTo={returnTo} />
      ))}
    </div>
  );
}
