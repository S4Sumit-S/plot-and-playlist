'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Toast from '@/components/Toast';
import { setTitleInPlaylist, createPlaylistAction } from '@/app/playlists/actions';
import { track } from '@/lib/analytics';

/** "Add to Playlist" menu: tick any of your playlists, or make a new one with this title in it. */
export default function AddToPlaylist({ titleId, titleName, playlists: initial }) {
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState(initial);
  const [toast, setToast] = useState(null);
  const [creating, setCreating] = useState(initial.length === 0);
  const [pending, start] = useTransition();
  const box = useRef(null);
  const count = lists.filter((l) => l.has).length;

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const toggle = (pl) => {
    const on = !pl.has;
    setLists((ls) => ls.map((x) => (x.id === pl.id ? { ...x, has: on, count: x.count + (on ? 1 : -1) } : x)));
    start(async () => {
      const r = await setTitleInPlaylist(pl.id, titleId, on);
      if (r?.error && !r.already) {
        setLists((ls) =>
          ls.map((x) => (x.id === pl.id ? { ...x, has: !on, count: x.count + (on ? -1 : 1) } : x)),
        );
        flash(r.error);
      } else flash(on ? `Added to “${pl.name}”` : `Removed from “${pl.name}”`);
    });
  };

  const create = (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('titleId', titleId);
    fd.set('stay', '1');
    fd.set('isPublic', 'on');
    const name = String(fd.get('name') || '').trim();
    if (!name) return;
    start(async () => {
      const r = await createPlaylistAction(null, fd);
      if (r?.ok) {
        track('playlist_create', { source: 'title_page' });
        setLists((ls) => [
          { id: r.playlist.id, name: r.playlist.name, has: true, count: 1, isPublic: r.playlist.isPublic },
          ...ls,
        ]);
        setCreating(false);
        flash(`Added to new playlist “${r.playlist.name}”`);
      } else flash(r?.errors?.name || r?.errors?.form || 'Couldn’t create the playlist.');
    });
  };

  return (
    <div className="addpl" ref={box}>
      <button
        type="button"
        className="btn tbtn2"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name={count ? 'check' : 'plus'} />{' '}
        {count ? `In ${count} playlist${count === 1 ? '' : 's'}` : 'Add to Playlist'}
      </button>
      {open && (
        <div className="addpl-menu" role="dialog" aria-label={`Add ${titleName} to a playlist`}>
          <b className="addpl-h">Save to playlist</b>
          {lists.length > 0 && (
            <ul>
              {lists.map((pl) => (
                <li key={pl.id}>
                  <label>
                    <input type="checkbox" checked={pl.has} onChange={() => toggle(pl)} disabled={pending} />
                    <span className="addpl-sw" style={{ background: pl.background || 'var(--wine)' }} />
                    <span className="addpl-name">{pl.name}</span>
                    {!pl.isPublic && <Icon name="lock" />}
                    <small>{pl.count}</small>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {creating ? (
            <form className="addpl-new" onSubmit={create}>
              <input
                className="field"
                name="name"
                maxLength={60}
                placeholder="New playlist name"
                autoFocus
                aria-label="New playlist name"
                required
              />
              <button className="btn btn-p btn-sm" disabled={pending}>
                Create &amp; add
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="addpl-newbtn"
              onClick={() => {
                track('playlist_create_click', { source: 'title_page' });
                setCreating(true);
              }}
            >
              <Icon name="plus" /> New playlist
            </button>
          )}
          <Link href="/playlists" className="addpl-all">
            Manage playlists <Icon name="arrowR" />
          </Link>
        </div>
      )}
      <Toast key={toast}>{toast}</Toast>
    </div>
  );
}
