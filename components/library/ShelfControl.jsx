'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Icon from '../Icon';
import { updateShelf } from '@/app/actions/library';
import { allowedStatuses, shelfLabel, progressPercent } from '@/lib/shelf-rules';
import { track, typeOf } from '@/lib/analytics';

const ICONS = { WANT: 'bookmark', IN_PROGRESS: 'clock', FINISHED: 'check', DROPPED: 'x' };
const day = (iso) => (iso ? iso.slice(0, 10) : '');

/** "Want to Read ▾" button with shelves, favourite heart, progress and dates. */
export default function ShelfControl({ titleId, slug, type, initial, signedIn, loginHref, children }) {
  const router = useRouter();
  const [entry, setEntry] = useState(initial);
  const [open, setOpen] = useState(false);
  const [showDates, setShowDates] = useState(false);
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const box = useRef(null);

  useEffect(() => {
    const close = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  if (!signedIn)
    return (
      <div className="shelf">
        <div className="shelf-row">
          <Link className="btn btn-p" href={loginHref}>
            <Icon name="bookmark" /> {shelfLabel(type, 'WANT')}
          </Link>
          {children}
          <span className="tsoon">Sign in to track, rate and review</span>
        </div>
      </div>
    );

  const send = (patch, optimistic) => {
    const before = entry;
    if (optimistic !== undefined) setEntry(optimistic);
    setMsg(null);
    start(async () => {
      const r = await updateShelf(titleId, patch);
      if (r.error) {
        setEntry(before);
        setMsg({ error: r.error });
      } else {
        setEntry(r.entry);
        if (patch.favourite === true)
          track('add_to_favourites', { content_type: typeOf(type), item_id: slug });
        setMsg({ ok: patch.status === null ? 'Removed from your shelves' : 'Saved' });
        router.refresh();
      }
    });
  };

  const status = entry?.status;
  const label = status ? shelfLabel(type, status) : shelfLabel(type, 'WANT');

  return (
    <div className="shelf" ref={box}>
      <div className="shelf-row">
        <div className="shelf-menu-wrap">
          <button
            className={`btn ${status ? 'btn-p on' : 'btn-p'}`}
            onClick={() => setOpen(!open)}
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={pending}
          >
            <Icon name={ICONS[status] || 'bookmark'} /> {label} <Icon name="chevD" />
          </button>
          {open && (
            <div className="shelf-menu" role="menu">
              {allowedStatuses(type).map((s) => (
                <button
                  key={s}
                  role="menuitemradio"
                  aria-checked={s === status}
                  onClick={() => {
                    setOpen(false);
                    if (s !== status) send({ status: s }, { ...(entry || {}), status: s });
                  }}
                >
                  <Icon name={ICONS[s]} /> {shelfLabel(type, s)}{' '}
                  {s === status && <Icon name="check" className="tick" />}
                </button>
              ))}
              {status && (
                <button
                  role="menuitem"
                  className="danger-item"
                  onClick={() => {
                    setOpen(false);
                    send({ status: null }, null);
                  }}
                >
                  <Icon name="x" /> Remove from shelves
                </button>
              )}
            </div>
          )}
        </div>
        <button
          className={`heartbtn ${entry?.favourite ? 'on' : ''}`}
          aria-pressed={Boolean(entry?.favourite)}
          title={entry?.favourite ? 'Remove from favourites' : 'Add to all-time favourites'}
          onClick={() =>
            send(
              { favourite: !entry?.favourite },
              { ...(entry || { status: 'FINISHED' }), favourite: !entry?.favourite },
            )
          }
          disabled={pending}
        >
          <Icon name="heart" />
        </button>
        {status && (
          <button className="linkbtn" onClick={() => setShowDates(!showDates)}>
            <Icon name="cal" /> {showDates ? 'Hide dates' : 'Dates'}
          </button>
        )}
        {children}
        {msg && <span className={msg.error ? 'shelf-err' : 'shelf-ok'}>{msg.error || msg.ok}</span>}
      </div>

      {status === 'IN_PROGRESS' && (
        <ProgressEditor
          type={type}
          entry={entry}
          disabled={pending}
          onSave={(p) => send(p, { ...entry, ...p })}
        />
      )}

      {status && showDates && (
        <form
          className="shelf-dates"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            send({ startedAt: f.get('startedAt') || null, finishedAt: f.get('finishedAt') || null });
          }}
        >
          <label>
            Started
            <input
              type="date"
              name="startedAt"
              defaultValue={day(entry.startedAt)}
              max={day(new Date().toISOString())}
            />
          </label>
          {status === 'FINISHED' && (
            <label>
              Finished
              <input
                type="date"
                name="finishedAt"
                defaultValue={day(entry.finishedAt)}
                max={day(new Date().toISOString())}
              />
            </label>
          )}
          <button className="btn btn-l btn-sm" disabled={pending}>
            Save dates
          </button>
        </form>
      )}
    </div>
  );
}

function ProgressEditor({ type, entry, onSave, disabled }) {
  const [p, setP] = useState(entry.progress ?? 0);
  const [of, setOf] = useState(entry.progressOf ?? '');
  const pct = progressPercent({ ...entry, progress: p, progressOf: Number(of) || null }, type);
  return (
    <form
      className="shelf-progress"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          type === 'SERIES'
            ? { progress: Number(p) || 0, progressOf: Number(of) || null }
            : { progress: Number(p) || 0 },
        );
      }}
    >
      {type === 'SERIES' ? (
        <>
          <label>
            Episode
            <input type="number" min="0" max="10000" value={p} onChange={(e) => setP(e.target.value)} />
          </label>
          <label>
            of
            <input
              type="number"
              min="1"
              max="10000"
              value={of}
              placeholder="?"
              onChange={(e) => setOf(e.target.value)}
            />
          </label>
        </>
      ) : (
        <label className="grow">
          Progress
          <input
            type="range"
            min="0"
            max="100"
            value={p}
            onChange={(e) => setP(e.target.value)}
            aria-label="Progress percent"
          />
          <b>{p}%</b>
        </label>
      )}
      <span className="pbar mini">
        <span>
          <i style={{ width: `${pct}%` }} />
        </span>
      </span>
      <button className="btn btn-l btn-sm" disabled={disabled}>
        Update progress
      </button>
    </form>
  );
}
