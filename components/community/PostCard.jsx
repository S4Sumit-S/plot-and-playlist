'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import Toast from '@/components/Toast';
import { timeAgo } from '@/components/profile/time';
import { likePostAction, saveAction, deletePostAction, hideAction } from '@/app/community/actions';
import Poll from './Poll';
import ReportDialog from './ReportDialog';
import { track } from '@/lib/analytics';

const isStaff = (u) => u?.role === 'ADMIN' || u?.role === 'MODERATOR';
const loginHref = (path) => `/login?callbackUrl=${encodeURIComponent(path)}`;

/** One post: in the feed (short) or on its own page (full). */
export default function PostCard({ post, viewer, full = false }) {
  const router = useRouter();
  const href = `/community/p/${post.id}`;
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likes);
  const [saved, setSaved] = useState(post.saved);
  const [hidden, setHidden] = useState(post.isHidden);
  const [revealed, setRevealed] = useState(!post.spoiler);
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState(null);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const menuRef = useRef(null);
  const isAuthor = viewer?.id === post.author.id;

  useEffect(() => {
    if (!menu) return;
    const close = (e) => !menuRef.current?.contains(e.target) && setMenu(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menu]);

  const flash = (text, kind = 'ok') => {
    setMsg({ text, kind });
    setTimeout(() => setMsg(null), 2600);
  };

  if (gone) return null;

  const toggleLike = () => {
    if (!viewer) return router.push(loginHref(href));
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    start(async () => {
      const r = await likePostAction(post.id, next);
      if (r?.error) {
        setLiked(!next);
        setLikes((n) => n + (next ? -1 : 1));
        flash(r.error, 'err');
      } else {
        setLikes(r.likes);
        if (next) track('post_like');
      }
    });
  };
  const toggleSave = () => {
    if (!viewer) return router.push(loginHref(href));
    const next = !saved;
    setSaved(next);
    start(async () => {
      const r = await saveAction(post.id, next);
      if (r?.error) {
        setSaved(!next);
        flash(r.error, 'err');
      } else flash(next ? 'Saved. Find it under “Saved”.' : 'Removed from Saved.');
    });
  };
  const share = async () => {
    const url = `${window.location.origin}${href}`;
    try {
      await navigator.clipboard.writeText(url);
      flash('Link copied.');
    } catch {
      window.prompt('Copy this link:', url);
    }
  };
  const remove = () => {
    if (!window.confirm('Delete this post and all its comments? This can’t be undone.')) return;
    start(async () => {
      const r = await deletePostAction(post.id);
      if (r?.error) return flash(r.error, 'err');
      if (full) router.push('/community?deleted=1');
      else setGone(true);
    });
  };
  const toggleHidden = () =>
    start(async () => {
      const r = await hideAction('post', post.id, !hidden);
      if (r?.error) return flash(r.error, 'err');
      setHidden(!hidden);
      flash(hidden ? 'Post is visible again.' : 'Post hidden from everyone but its author and moderators.');
    });

  return (
    <article
      className={`panel post ${hidden ? 'is-hidden' : ''} ${full ? 'full' : ''}`}
      aria-labelledby={`ph-${post.id}`}
    >
      {hidden && (
        <p className="hiddenbar">
          <Icon name="eyeoff" /> Hidden by the moderators
          {isAuthor && !isStaff(viewer) ? '. Only you can see it.' : '.'}
        </p>
      )}
      <div className="hd">
        <Link href={`/u/${post.author.username}`} className="who">
          <Avatar name={post.author.name} image={post.author.image} username={post.author.username} />
          <b>{post.author.name || post.author.username}</b>
        </Link>
        <small>
          <time dateTime={new Date(post.createdAt).toISOString()} suppressHydrationWarning>
            {timeAgo(post.createdAt)}
          </time>
          {post.edited && ' · edited'}
          {post.club && (
            <>
              {' · in '}
              <Link href={`/community/c/${post.club.slug}`} className="clublink">
                {post.club.name}
              </Link>
            </>
          )}
        </small>
        <span className="tagp">{post.tag}</span>
      </div>

      {full ? (
        <h1 id={`ph-${post.id}`} className="post-h1">
          {post.heading}
        </h1>
      ) : (
        <h4 id={`ph-${post.id}`}>
          <Link href={href}>{post.heading}</Link>
        </h4>
      )}

      {post.titles.length > 0 && (
        <div className="titlechips">
          {post.titles.map((t) => (
            <Link key={t.id} className="titlechip" href={`/title/${t.slug}`}>
              <Icon name={t.type === 'Book' ? 'book' : t.type === 'Series' ? 'tv' : 'film'} /> {t.title}
              {t.year ? ` (${t.year})` : ''}
            </Link>
          ))}
        </div>
      )}

      {post.body &&
        (revealed ? (
          <p className={`pbody ${full ? '' : 'clamp'}`}>{post.body}</p>
        ) : (
          <button type="button" className="spoilerbox" onClick={() => setRevealed(true)}>
            <span className="pbody spoiler" aria-hidden>
              {post.body.slice(0, 280)}
            </span>
            <span className="reveal">
              <Icon name="eyeoff" /> Contains spoilers. Tap to reveal
            </span>
          </button>
        ))}

      {post.poll && <Poll poll={post.poll} signedIn={Boolean(viewer)} postId={post.id} />}

      <div className="ac">
        <button
          type="button"
          className={liked ? 'liked' : ''}
          onClick={toggleLike}
          aria-pressed={liked}
          aria-label={`${liked ? 'Unlike' : 'Like'} (${likes} likes)`}
          disabled={pending}
        >
          <Icon name="heart" /> {likes}
        </button>
        <Link href={`${href}#comments`} aria-label={`${post.comments} comments`}>
          <Icon name="msg" /> {post.comments}
        </Link>
        <button type="button" onClick={share}>
          <Icon name="share" /> Share
        </button>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className={saved ? 'saved' : ''}
          onClick={toggleSave}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from Saved' : 'Save'}
          title={saved ? 'Saved' : 'Save for later'}
        >
          <Icon name="bookmark" />
        </button>
        {viewer && (
          <div className="pmenu" ref={menuRef}>
            <button
              type="button"
              aria-label="More options"
              aria-expanded={menu}
              onClick={(e) => {
                e.stopPropagation();
                setMenu(!menu);
              }}
            >
              <Icon name="dots" />
            </button>
            {menu && (
              <div className="pmenu-list" role="menu">
                {isAuthor && (
                  <Link className="menuitem" href={`${href}/edit`} role="menuitem">
                    <Icon name="edit" /> Edit
                  </Link>
                )}
                {(isAuthor || isStaff(viewer)) && (
                  <button type="button" className="menuitem" role="menuitem" onClick={remove}>
                    <Icon name="trash" /> Delete
                  </button>
                )}
                {isStaff(viewer) && (
                  <button type="button" className="menuitem" role="menuitem" onClick={toggleHidden}>
                    <Icon name={hidden ? 'eye' : 'eyeoff'} /> {hidden ? 'Unhide' : 'Hide (moderator)'}
                  </button>
                )}
                {!isAuthor && <ReportDialog type="post" id={post.id} label="Report post" />}
              </div>
            )}
          </div>
        )}
      </div>
      {msg && <Toast kind={msg.kind}>{msg.text}</Toast>}
    </article>
  );
}
