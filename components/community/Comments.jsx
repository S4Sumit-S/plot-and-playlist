'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import Toast from '@/components/Toast';
import { timeAgo } from '@/components/profile/time';
import { commentAction, deleteCommentAction, likeCommentAction, hideAction } from '@/app/community/actions';
import ReportDialog from './ReportDialog';
import { track } from '@/lib/analytics';

const isStaff = (u) => u?.role === 'ADMIN' || u?.role === 'MODERATOR';

function CommentForm({ postId, parentId = null, onDone, autoFocus = false, placeholder = 'Add a comment…' }) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="cform"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await commentAction(postId, { body, parentId });
          if (r?.error) return setError(r.error);
          track('comment_create');
          setBody('');
          onDone?.(r.id);
          router.refresh();
        });
      }}
    >
      <textarea
        className="field"
        rows={parentId ? 2 : 3}
        value={body}
        maxLength={2000}
        required
        placeholder={placeholder}
        aria-label={parentId ? 'Your reply' : 'Your comment'}
        autoFocus={autoFocus}
        onChange={(e) => setBody(e.target.value)}
      />
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="row-end">
        {parentId && (
          <button type="button" className="linkbtn" onClick={() => onDone?.(null)}>
            Cancel
          </button>
        )}
        <button className="btn btn-p btn-sm" disabled={pending || !body.trim()}>
          {pending ? 'Posting…' : parentId ? 'Reply' : 'Comment'}
        </button>
      </div>
    </form>
  );
}

function Comment({ c, postId, viewer, onReply, isReply }) {
  const router = useRouter();
  const [liked, setLiked] = useState(c.liked);
  const [likes, setLikes] = useState(c.likes);
  const [hidden, setHidden] = useState(c.isHidden);
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const mine = viewer?.id === c.author.id;
  const flash = (text, kind = 'ok') => {
    setMsg({ text, kind });
    setTimeout(() => setMsg(null), 2600);
  };

  return (
    <div className={`cmt ${hidden ? 'is-hidden' : ''}`} id={`c-${c.id}`}>
      <Link href={`/u/${c.author.username}`} aria-hidden tabIndex={-1}>
        <Avatar
          name={c.author.name}
          image={c.author.image}
          username={c.author.username}
          size={isReply ? 30 : 36}
        />
      </Link>
      <div className="cmt-b">
        <div className="cmt-h">
          <Link href={`/u/${c.author.username}`}>
            <b>{c.author.name || c.author.username}</b>
          </Link>
          <small className="muted">
            <time dateTime={new Date(c.createdAt).toISOString()} suppressHydrationWarning>
              {timeAgo(c.createdAt)}
            </time>
          </small>
          {hidden && <span className="hidchip">Hidden</span>}
        </div>
        <p className="pbody">{c.body}</p>
        <div className="cmt-ac">
          <button
            type="button"
            className={liked ? 'liked' : ''}
            aria-pressed={liked}
            aria-label={`${liked ? 'Unlike' : 'Like'} comment (${likes} likes)`}
            disabled={pending}
            onClick={() => {
              if (!viewer)
                return router.push(`/login?callbackUrl=${encodeURIComponent(`/community/p/${postId}`)}`);
              const next = !liked;
              setLiked(next);
              setLikes((n) => n + (next ? 1 : -1));
              start(async () => {
                const r = await likeCommentAction(c.id, next);
                if (r?.error) {
                  setLiked(!next);
                  setLikes((n) => n + (next ? -1 : 1));
                  flash(r.error, 'err');
                } else setLikes(r.likes);
              });
            }}
          >
            <Icon name="heart" /> {likes}
          </button>
          {viewer && (
            <button type="button" onClick={() => onReply(isReply ? c.parentId : c.id)}>
              <Icon name="msg" /> Reply
            </button>
          )}
          {(mine || isStaff(viewer)) && (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('Delete this comment? Replies to it are deleted too.')) return;
                start(async () => {
                  const r = await deleteCommentAction(c.id, postId);
                  if (r?.error) flash(r.error, 'err');
                  else router.refresh();
                });
              }}
            >
              <Icon name="trash" /> Delete
            </button>
          )}
          {isStaff(viewer) && (
            <button
              type="button"
              onClick={() =>
                start(async () => {
                  const r = await hideAction('comment', c.id, !hidden);
                  if (r?.error) flash(r.error, 'err');
                  else setHidden(!hidden);
                })
              }
            >
              <Icon name={hidden ? 'eye' : 'eyeoff'} /> {hidden ? 'Unhide' : 'Hide'}
            </button>
          )}
          {viewer && !mine && <ReportDialog type="comment" id={c.id} label="Report" className="" />}
        </div>
      </div>
      {msg && <Toast kind={msg.kind}>{msg.text}</Toast>}
    </div>
  );
}

/** The comment thread under a post: comments with one level of replies. */
export default function Comments({
  postId,
  comments,
  viewer,
  title = null,
  id = 'comments',
  placeholder,
  emptyText = 'No comments yet. Start the conversation!',
  bare = false,
}) {
  const [replyTo, setReplyTo] = useState(null);
  const count = comments.reduce((n, c) => n + 1 + c.replies.length, 0);
  const label = `${count} Comment${count === 1 ? '' : 's'}`;
  return (
    <section className={`${bare ? '' : 'panel '}comments`} id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="h2">
        <Icon name="msg" /> {title ? title : label}
        {title && <small className="muted ccount"> · {label}</small>}
      </h2>
      {viewer ? (
        <CommentForm postId={postId} placeholder={placeholder} />
      ) : (
        <p className="muted">
          <Link href={`/login?callbackUrl=${encodeURIComponent(`/community/p/${postId}`)}`}>Log in</Link> to
          join the conversation.
        </p>
      )}
      {comments.length === 0 && <p className="muted empty">{emptyText}</p>}
      <div className="cmts">
        {comments.map((c) => (
          <div key={c.id} className="thread">
            <Comment c={c} postId={postId} viewer={viewer} onReply={setReplyTo} />
            {(c.replies.length > 0 || replyTo === c.id) && (
              <div className="replies">
                {c.replies.map((r) => (
                  <Comment key={r.id} c={r} postId={postId} viewer={viewer} onReply={setReplyTo} isReply />
                ))}
                {replyTo === c.id && (
                  <CommentForm
                    postId={postId}
                    parentId={c.id}
                    autoFocus
                    placeholder={`Reply to ${c.author.name || c.author.username}…`}
                    onDone={() => setReplyTo(null)}
                  />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
