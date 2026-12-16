'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { clubAction } from '@/app/community/actions';

/** Join / Leave button for a club. */
export default function ClubJoin({ clubId, joined: initial, signedIn, slug, small = false }) {
  const router = useRouter();
  const [joined, setJoined] = useState(initial);
  const [pending, start] = useTransition();
  const cls = `btn ${small ? 'btn-sm' : ''} ${joined ? 'btn-ol' : 'btn-p'}`;
  if (!signedIn)
    return (
      <a className={cls} href={`/login?callbackUrl=${encodeURIComponent(`/community/c/${slug}`)}`}>
        <Icon name="users" /> Join
      </a>
    );
  return (
    <button
      type="button"
      className={cls}
      aria-pressed={joined}
      disabled={pending}
      onClick={() => {
        const next = !joined;
        setJoined(next);
        start(async () => {
          const r = await clubAction(clubId, next);
          if (r?.error) setJoined(!next);
          else router.refresh();
        });
      }}
    >
      <Icon name={joined ? 'check' : 'users'} /> {joined ? 'Joined' : 'Join'}
    </button>
  );
}
