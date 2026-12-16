'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { joinChallengeAction } from '@/app/community/actions';
import { track } from '@/lib/analytics';

/** Join / Leave a challenge. Leaving asks first, because progress is worked out again from scratch. */
export default function JoinChallenge({ id, slug, joined: initial, ended = false, small = false }) {
  const router = useRouter();
  const [joined, setJoined] = useState(initial);
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  if (ended && !joined) return <span className="muted small">This challenge has ended.</span>;
  const act = (next) => {
    if (!next && !window.confirm('Leave this challenge? Your progress here will be cleared.')) return;
    setError(null);
    setJoined(next);
    start(async () => {
      const r = await joinChallengeAction(id, next);
      if (r?.signIn)
        return router.push(`/login?callbackUrl=${encodeURIComponent(`/community/challenges/${slug}`)}`);
      if (r?.error) {
        setJoined(!next);
        return setError(r.error);
      }
      if (next) track('challenge_join', { challenge: slug });
      router.refresh();
    });
  };
  return (
    <span className="joinwrap">
      {joined ? (
        <button
          type="button"
          className={`btn btn-ol ${small ? 'btn-sm' : ''}`}
          disabled={pending || ended}
          onClick={() => act(false)}
        >
          <Icon name="check" /> Joined{ended ? '' : ' · Leave'}
        </button>
      ) : (
        <button
          type="button"
          className={`btn btn-p ${small ? 'btn-sm' : ''}`}
          disabled={pending}
          onClick={() => act(true)}
        >
          <Icon name="trophy" /> {pending ? 'Joining…' : 'Join challenge'}
        </button>
      )}
      {error && (
        <span className="err small" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
