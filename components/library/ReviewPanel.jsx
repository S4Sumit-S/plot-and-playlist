'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import StarInput from './StarInput';
import { saveReviewAction, deleteReviewAction } from '@/app/actions/library';
import { track, typeOf } from '@/lib/analytics';

const WORDS = {
  0.5: 'Awful',
  1: 'Bad',
  1.5: 'Poor',
  2: 'Meh',
  2.5: 'Okay',
  3: 'Good',
  3.5: 'Really good',
  4: 'Great',
  4.5: 'Amazing',
  5: 'All-time favourite',
};

/** Your rating and review for a title. */
export default function ReviewPanel({ titleId, type, initial, signedIn, loginHref }) {
  const router = useRouter();
  const [rating, setRating] = useState(initial?.rating ?? null);
  const [body, setBody] = useState(initial?.body ?? '');
  const [spoiler, setSpoiler] = useState(Boolean(initial?.spoiler));
  const [saved, setSaved] = useState(Boolean(initial));
  const [writing, setWriting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();

  if (!signedIn)
    return (
      <div className="myreview">
        <h3>Your rating</h3>
        <p className="tsoon">
          <Link className="link" href={loginHref}>
            Sign in
          </Link>{' '}
          to rate and review.
        </p>
      </div>
    );

  const run = (fn, ok) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (r.error) setMsg({ error: r.error });
      else {
        setMsg({ ok });
        router.refresh();
      }
    });

  const rate = (v) => {
    setRating(v);
    setSaved(true);
    run(async () => {
      const r = await saveReviewAction(titleId, { rating: v });
      if (!r.error) track('rate_title', { content_type: typeOf(type), rating: v });
      return r;
    }, 'Rating saved');
  };

  return (
    <div className="myreview">
      <h3>Your rating</h3>
      <div className="myrate">
        <StarInput value={rating} onChange={rate} disabled={pending} />
        {rating && <span className="rateword">{WORDS[rating]}</span>}
      </div>

      {!writing && (
        <div className="myreview-actions">
          <button className="linkbtn" onClick={() => setWriting(true)}>
            {initial?.body || body ? 'Edit your review' : 'Write a review'}
          </button>
          {saved && (
            <button className="linkbtn muted" onClick={() => setConfirmDelete(true)}>
              Remove rating
            </button>
          )}
        </div>
      )}

      {confirmDelete && (
        <div className="confirmbox">
          Remove your rating{body ? ' and review' : ''}?{' '}
          <button
            className="btn btn-danger btn-sm"
            disabled={pending}
            onClick={() => {
              setConfirmDelete(false);
              run(async () => {
                const r = await deleteReviewAction(titleId);
                if (!r.error) {
                  setRating(null);
                  setBody('');
                  setSpoiler(false);
                  setSaved(false);
                }
                return r;
              }, 'Removed');
            }}
          >
            Remove
          </button>{' '}
          <button className="linkbtn" onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </div>
      )}

      {writing && (
        <form
          className="reviewform"
          onSubmit={(e) => {
            e.preventDefault();
            if (!rating) return setMsg({ error: 'Pick a star rating first.' });
            run(async () => {
              const r = await saveReviewAction(titleId, { rating, body, spoiler });
              if (!r.error) {
                setWriting(false);
                setSaved(true);
                track('review_submit', {
                  content_type: typeOf(type),
                  rating,
                  has_text: Boolean(body.trim()),
                });
              }
              return r;
            }, 'Review saved');
          }}
        >
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            maxLength={5000}
            placeholder="What did you think? No spoilers unless you tick the box below."
            aria-label="Your review"
          />
          <div className="reviewform-row">
            <label>
              <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} />{' '}
              Contains spoilers
            </label>
            <small>{body.length}/5000</small>
            <span className="sp" />
            <button type="button" className="linkbtn" onClick={() => setWriting(false)}>
              Cancel
            </button>
            <button className="btn btn-p btn-sm" disabled={pending}>
              {pending ? 'Saving…' : 'Save review'}
            </button>
          </div>
        </form>
      )}
      {msg && <p className={msg.error ? 'shelf-err' : 'shelf-ok'}>{msg.error || msg.ok}</p>}
    </div>
  );
}
