'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { createPostAction, updatePostAction } from '@/app/community/actions';
import TitlePicker from './TitlePicker';
import { track } from '@/lib/analytics';

const TAGS = ['Discussion', 'Review', 'Recommendation', 'Theory', 'Question', 'Book vs Screen', 'News'];

/**
 * Write a post (or edit one). Starts as a one-line box that opens into the full form.
 * Signed-out visitors see a prompt to log in instead.
 */
export default function Composer({
  user,
  clubs = [],
  clubId = '',
  titles = [],
  open: startOpen = false,
  post = null, // editing
  returnTo = '/community',
}) {
  const router = useRouter();
  const editing = Boolean(post);
  const [open, setOpen] = useState(startOpen || editing);
  const [heading, setHeading] = useState(post?.heading || '');
  const [body, setBody] = useState(post?.body || '');
  const [tag, setTag] = useState(post?.tag || 'Discussion');
  const [club, setClub] = useState(post?.club?.id || clubId || '');
  const [linked, setLinked] = useState(post?.titles || titles);
  const [spoiler, setSpoiler] = useState(post?.spoiler || false);
  const [poll, setPoll] = useState(null); // array of option strings when on
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();

  if (!user)
    return (
      <div className="panel compose">
        <div className="r">
          <span className="ava" style={{ background: 'var(--rose-l)', color: 'var(--wine)' }}>
            <Icon name="user" />
          </span>
          <Link className="fakein" href={`/login?callbackUrl=${encodeURIComponent(returnTo)}`}>
            Log in to share a thought, review or recommendation…
          </Link>
        </div>
      </div>
    );

  const reset = () => {
    setHeading('');
    setBody('');
    setTag('Discussion');
    setSpoiler(false);
    setPoll(null);
    setLinked(titles);
    setClub(clubId || '');
    setOpen(false);
  };

  const submit = (e) => {
    e.preventDefault();
    setError(null);
    const input = {
      heading,
      body,
      tag,
      clubId: club || undefined,
      titleIds: linked.map((t) => t.id),
      spoiler,
      ...(editing ? {} : { poll: poll ? { options: poll } : null }),
    };
    start(async () => {
      const r = editing ? await updatePostAction(post.id, input) : await createPostAction(input);
      if (r?.error) return setError(r.error);
      if (editing) {
        router.push(`/community/p/${post.id}?saved=1`);
        return;
      }
      track('post_create');
      reset();
      router.push(`/community/p/${r.id}?posted=1`);
    });
  };

  if (!open)
    return (
      <div className="panel compose">
        <div className="r">
          <Avatar name={user.name} image={user.image} username={user.username} />
          <button type="button" className="fakein" onClick={() => setOpen(true)}>
            Share a thought, review or recommendation…
          </button>
        </div>
        <div className="tools2">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setPoll(['', '']);
            }}
          >
            <Icon name="chart" /> Add Poll
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setSpoiler(true);
            }}
          >
            <Icon name="eyeoff" /> Add Spoiler
          </button>
          <button type="button" onClick={() => setOpen(true)}>
            <Icon name="book" /> Link Titles
          </button>
        </div>
      </div>
    );

  return (
    <form
      className="panel compose open plform"
      onSubmit={submit}
      aria-label={editing ? 'Edit post' : 'New post'}
    >
      <div className="r">
        <Avatar name={user.name} image={user.image} username={user.username} />
        <b>{editing ? 'Edit your post' : 'New post'}</b>
        {!editing && (
          <button type="button" className="iconbtn x" aria-label="Close" onClick={reset}>
            <Icon name="x" />
          </button>
        )}
      </div>
      <label>
        <span className="flabel">Title</span>
        <input
          className="field"
          value={heading}
          onChange={(e) => setHeading(e.target.value)}
          maxLength={160}
          required
          minLength={3}
          placeholder="What do you want to talk about?"
          autoFocus={!editing}
        />
      </label>
      <label>
        <span className="flabel">
          Your post <small>(optional)</small>
        </span>
        <textarea
          className="field"
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={5000}
          placeholder="Thoughts, theories, recommendations…"
        />
      </label>
      <div className="cgrid">
        <label>
          <span className="flabel">Topic</span>
          <select className="field" value={tag} onChange={(e) => setTag(e.target.value)}>
            {TAGS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="flabel">
            Club <small>(optional)</small>
          </span>
          <select className="field" value={club} onChange={(e) => setClub(e.target.value)}>
            <option value="">No club: everyone</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="lbl">
        <span className="flabel">
          Link books, movies or series <small>(optional, up to 5)</small>
        </span>
        <TitlePicker value={linked} onChange={setLinked} />
      </div>
      <label className="check">
        <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} />
        <span>
          Contains spoilers
          <small>The text stays blurred until someone taps to reveal it.</small>
        </span>
      </label>
      {!editing &&
        (poll ? (
          <fieldset className="pollbuild">
            <legend>
              Poll options <small>(2 to 6)</small>
            </legend>
            {poll.map((o, i) => (
              <div key={i} className="popt-in">
                <input
                  className="field"
                  value={o}
                  maxLength={80}
                  placeholder={`Option ${i + 1}`}
                  aria-label={`Poll option ${i + 1}`}
                  onChange={(e) => setPoll(poll.map((x, j) => (j === i ? e.target.value : x)))}
                />
                {poll.length > 2 && (
                  <button
                    type="button"
                    className="iconbtn"
                    aria-label={`Remove option ${i + 1}`}
                    onClick={() => setPoll(poll.filter((_, j) => j !== i))}
                  >
                    <Icon name="x" />
                  </button>
                )}
              </div>
            ))}
            <div className="row-start">
              {poll.length < 6 && (
                <button type="button" className="linkbtn" onClick={() => setPoll([...poll, ''])}>
                  <Icon name="plus" /> Add option
                </button>
              )}
              <button type="button" className="linkbtn" onClick={() => setPoll(null)}>
                Remove poll
              </button>
            </div>
          </fieldset>
        ) : (
          <button type="button" className="linkbtn" onClick={() => setPoll(['', ''])}>
            <Icon name="chart" /> Add a poll
          </button>
        ))}
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="row-end">
        {editing ? (
          <Link className="linkbtn" href={`/community/p/${post.id}`}>
            Cancel
          </Link>
        ) : (
          <button type="button" className="linkbtn" onClick={reset}>
            Cancel
          </button>
        )}
        <button className="btn btn-p" disabled={pending}>
          {pending ? 'Saving…' : editing ? 'Save changes' : 'Post'}
        </button>
      </div>
    </form>
  );
}
