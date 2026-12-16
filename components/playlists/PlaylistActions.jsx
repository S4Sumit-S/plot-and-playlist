'use client';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { likeAction, featureAction } from '@/app/playlists/actions';
import { track } from '@/lib/analytics';

/** Like (♥) button with the count; signed-out visitors are sent to log in. */
export function LikeButton({ id, liked: initialLiked, likes: initialLikes, signedIn, isOwner }) {
  const [liked, setLiked] = useState(initialLiked);
  const [likes, setLikes] = useState(initialLikes);
  const [pending, start] = useTransition();
  if (isOwner)
    return (
      <span className="plstat" title="Likes">
        <Icon name="heart" /> {likes}
      </span>
    );
  if (!signedIn)
    return (
      <a className="btn btn-o btn-sm" href={`/login?callbackUrl=${encodeURIComponent(`/playlists/${id}`)}`}>
        <Icon name="heart" /> Like · {likes}
      </a>
    );
  return (
    <button
      type="button"
      className={`btn btn-sm ${liked ? 'btn-p' : 'btn-o'}`}
      aria-pressed={liked}
      disabled={pending}
      onClick={() => {
        const next = !liked;
        setLiked(next);
        setLikes((n) => n + (next ? 1 : -1));
        start(async () => {
          const r = await likeAction(id, next);
          if (r?.error) {
            setLiked(!next);
            setLikes((n) => n + (next ? -1 : 1));
          } else {
            setLikes(r.likes);
            if (next) track('playlist_save');
          }
        });
      }}
    >
      <Icon name="heart" /> {liked ? 'Liked' : 'Like'} · {likes}
    </button>
  );
}

/** Copies the playlist's link. */
export function ShareButton({ isPublic }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-o btn-sm"
      title={isPublic ? 'Copy link' : 'Private: only you can open this link'}
      onClick={async () => {
        track('playlist_share');
        try {
          await navigator.clipboard.writeText(window.location.href.split('?')[0]);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt('Copy this link:', window.location.href.split('?')[0]);
        }
      }}
    >
      <Icon name={done ? 'check' : 'link'} /> {done ? 'Link copied' : 'Share'}
    </button>
  );
}

/** Staff-only: show on the home page and the Featured tab. */
export function FeatureToggle({ id, featured: initial, isPublic }) {
  const [featured, setFeatured] = useState(initial);
  const [pending, start] = useTransition();
  if (!isPublic && !featured) return null;
  return (
    <button
      type="button"
      className="btn btn-o btn-sm"
      disabled={pending}
      aria-pressed={featured}
      onClick={() =>
        start(async () => {
          const r = await featureAction(id, !featured);
          if (!r?.error) setFeatured(!featured);
        })
      }
    >
      <Icon name="sparkle" /> {featured ? 'Unfeature' : 'Feature'}
    </button>
  );
}
