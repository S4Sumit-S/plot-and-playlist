'use client';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { voteAction } from '@/app/community/actions';

/** A poll inside a post. Results show once you've voted (or to signed-out visitors). */
export default function Poll({ poll: initial, signedIn, postId }) {
  const [poll, setPoll] = useState(initial);
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const showResults = Boolean(poll.voted) || !signedIn;

  const vote = (optionId) =>
    start(async () => {
      setError(null);
      const r = await voteAction(poll.id, optionId);
      if (r?.error) setError(r.error);
      else setPoll(r.poll);
    });

  return (
    <div className="poll" aria-busy={pending}>
      {poll.options.map((o) => {
        const pct = poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
        const mine = poll.voted === o.id;
        return showResults ? (
          <button
            key={o.id}
            type="button"
            className={`popt res ${mine ? 'mine' : ''}`}
            onClick={() => signedIn && vote(mine ? null : o.id)}
            disabled={!signedIn || pending}
            aria-pressed={mine}
            title={signedIn ? (mine ? 'Take back your vote' : 'Change your vote') : undefined}
          >
            <i style={{ width: `${pct}%` }} />
            <span>
              {mine && <Icon name="check" />} {o.label}
            </span>
            <b>{pct}%</b>
          </button>
        ) : (
          <button key={o.id} type="button" className="popt" onClick={() => vote(o.id)} disabled={pending}>
            {o.label}
          </button>
        );
      })}
      <small className="muted">
        {poll.total} vote{poll.total === 1 ? '' : 's'}
        {!signedIn && (
          <>
            {' · '}
            <a href={`/login?callbackUrl=${encodeURIComponent(`/community/p/${postId}`)}`}>Log in to vote</a>
          </>
        )}
        {poll.voted && ' · Tap your choice to take it back, or another to change'}
      </small>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
