'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { followAction } from '@/app/community/actions';

/** Follow / Following button for a member. */
export default function FollowButton({ userId, username, following: initial, signedIn, small = false }) {
  const router = useRouter();
  const [following, setFollowing] = useState(initial);
  const [hover, setHover] = useState(false);
  const [pending, start] = useTransition();
  const cls = `btn ${small ? 'btn-sm' : ''} ${following ? 'btn-ol' : 'btn-p'}`;
  if (!signedIn)
    return (
      <a className={cls} href={`/login?callbackUrl=${encodeURIComponent(`/u/${username}`)}`}>
        <Icon name="plus" /> Follow
      </a>
    );
  return (
    <button
      type="button"
      className={cls}
      aria-pressed={following}
      disabled={pending}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={() => {
        const next = !following;
        setFollowing(next);
        start(async () => {
          const r = await followAction(userId, next);
          if (r?.error) setFollowing(!next);
          else router.refresh();
        });
      }}
    >
      <Icon name={following ? 'check' : 'plus'} /> {following ? (hover ? 'Unfollow' : 'Following') : 'Follow'}
    </button>
  );
}
