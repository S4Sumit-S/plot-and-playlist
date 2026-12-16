'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Toast from '@/components/Toast';
import Cover from '@/components/Cover';
import { moveItemAction, setTitleInPlaylist, noteAction } from '@/app/playlists/actions';

const ratingText = (t) => `${t.rating.toFixed(1)}${t.type === 'Book' ? '/5' : '/10'}`;

/** The titles in a playlist. Owners can reorder, remove and add a short note to each. */
export default function PlaylistItems({ playlistId, items: initial, canEdit }) {
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState(null);

  const run = (optimistic, call) => {
    const before = items;
    setItems(optimistic(items));
    start(async () => {
      const r = await call();
      if (r?.error) {
        setItems(before);
        setMessage(r.error);
      }
    });
  };
  const move = (titleId, to) =>
    run(
      (list) => {
        const i = list.findIndex((x) => x.titleId === titleId);
        const j = to === 'up' ? i - 1 : to === 'down' ? i + 1 : to === 'top' ? 0 : list.length - 1;
        if (j < 0 || j >= list.length || i === j) return list;
        const copy = [...list];
        const [it] = copy.splice(i, 1);
        copy.splice(j, 0, it);
        return copy;
      },
      () => moveItemAction(playlistId, titleId, to),
    );
  const remove = (titleId, name) => {
    run(
      (list) => list.filter((x) => x.titleId !== titleId),
      () => setTitleInPlaylist(playlistId, titleId, false),
    );
    setMessage(`Removed “${name}”.`);
  };
  const saveNote = (titleId, note) => {
    run(
      (list) => list.map((x) => (x.titleId === titleId ? { ...x, note: note.trim() || null } : x)),
      () => noteAction(playlistId, titleId, note),
    );
    setEditing(null);
  };

  if (!items.length)
    return (
      <div className="plempty">
        <Icon name="plus" />
        <p>
          {canEdit
            ? 'This playlist is empty. Open any book, movie or series and use “Add to Playlist”.'
            : 'This playlist is empty.'}
        </p>
        {canEdit && (
          <div className="plempty-btns">
            <Link className="btn btn-l" href="/books">
              Browse books
            </Link>
            <Link className="btn btn-l" href="/movies">
              Browse movies &amp; series
            </Link>
          </div>
        )}
      </div>
    );

  return (
    <>
      <Toast key={message + items.length}>{message}</Toast>
      <ol className={`plitems ${pending ? 'busy' : ''}`}>
        {items.map((it, i) => (
          <li key={it.titleId} className="plitem">
            <span className="plnum">{i + 1}</span>
            <Link href={`/title/${it.title.slug}`} className="plcover" tabIndex={-1} aria-hidden>
              <Cover title={it.title} small />
            </Link>
            <div className="plinfo">
              <Link href={`/title/${it.title.slug}`}>
                <b>{it.title.title}</b>
              </Link>
              <small className="muted">
                {it.title.creator} · {it.title.type}
                {it.title.year ? ` · ${it.title.year}` : ''} · ★ {ratingText(it.title)}
              </small>
              {editing === it.titleId ? (
                <form
                  className="plnote-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveNote(it.titleId, e.currentTarget.note.value);
                  }}
                >
                  <input
                    className="field"
                    name="note"
                    maxLength={200}
                    defaultValue={it.note || ''}
                    placeholder="Why it’s here, e.g. “Watch with tissues”"
                    autoFocus
                    aria-label={`Note for ${it.title.title}`}
                  />
                  <button className="btn btn-p btn-sm">Save</button>
                  <button type="button" className="linkbtn" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                it.note && <p className="plnote">“{it.note}”</p>
              )}
            </div>
            {canEdit && editing !== it.titleId && (
              <div className="plctl">
                <button
                  type="button"
                  onClick={() => move(it.titleId, 'up')}
                  disabled={i === 0}
                  aria-label={`Move ${it.title.title} up`}
                >
                  <Icon name="chevU" />
                </button>
                <button
                  type="button"
                  onClick={() => move(it.titleId, 'down')}
                  disabled={i === items.length - 1}
                  aria-label={`Move ${it.title.title} down`}
                >
                  <Icon name="chevD" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(it.titleId)}
                  aria-label={`${it.note ? 'Edit' : 'Add a'} note for ${it.title.title}`}
                  title="Note"
                >
                  <Icon name="note" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(it.titleId, it.title.title)}
                  aria-label={`Remove ${it.title.title}`}
                  title="Remove"
                >
                  <Icon name="trash" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
