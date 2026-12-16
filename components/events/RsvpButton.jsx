'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { rsvpAction } from '@/app/community/actions';

/** "I'm going" for an event. Going members get a reminder notification when it's about to start. */
export default function RsvpButton({
  eventId,
  going: initial,
  count: initialCount,
  small = false,
  disabled = false,
}) {
  const router = useRouter();
  const [going, setGoing] = useState(initial);
  const [count, setCount] = useState(initialCount);
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  return (
    <span className="joinwrap">
      <button
        type="button"
        className={`btn ${small ? 'btn-sm' : ''} ${going ? 'btn-l' : 'btn-p'}`}
        aria-pressed={going}
        disabled={pending || (disabled && !going)}
        onClick={() => {
          const next = !going;
          setError(null);
          setGoing(next);
          setCount((n) => n + (next ? 1 : -1));
          start(async () => {
            const r = await rsvpAction(eventId, next);
            if (r?.signIn)
              return router.push(`/login?callbackUrl=${encodeURIComponent(`/community/events/${eventId}`)}`);
            if (r?.error) {
              setGoing(!next);
              setCount((n) => n + (next ? -1 : 1));
              return setError(r.error);
            }
            setCount(r.count);
            router.refresh();
          });
        }}
      >
        <Icon name={going ? 'check' : 'cal'} /> {going ? 'Going' : 'I’m going'}
        {!small && count > 0 && <span className="cnt">{count}</span>}
      </button>
      {error && (
        <span className="err small" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
