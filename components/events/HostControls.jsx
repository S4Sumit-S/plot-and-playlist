'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import {
  hostControlAction,
  cancelEventAction,
  deleteEventAction,
  openStageAction,
} from '@/app/community/actions';

const LENGTHS = [
  [15, '15 min'],
  [30, '30 min'],
  [60, '1 hour'],
  [120, '2 hours'],
  [240, '4 hours'],
];

/**
 * Everything a host (moderator or admin) can do with an event: start it early, end it, extend or
 * reopen it, close the chat, edit, cancel or delete. `compact` is the admin-table version.
 */
export default function HostControls({ event: e, compact = false, afterDelete = null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [minutes, setMinutes] = useState(60);
  const [error, setError] = useState(null);
  const status = e.status;

  const go = (fn, confirm) => {
    if (confirm && !window.confirm(confirm)) return;
    setError(null);
    start(async () => {
      const r = await fn();
      if (r?.error) return setError(r.error);
      if (afterDelete && fn === del) return router.push(afterDelete);
      router.refresh();
    });
  };
  const ctl = (action, extra) => () => hostControlAction(e.id, action, extra);
  const del = () => deleteEventAction(e.id);

  return (
    <div className={`hostctl ${compact ? 'compact' : 'panel box'}`}>
      {!compact && (
        <div className="hostctl-head">
          <b>
            <Icon name="gear" /> Host controls
          </b>
          <span className="muted small">Only moderators and admins see this.</span>
        </div>
      )}
      <div className="hostctl-row">
        {status === 'upcoming' && (
          <button
            type="button"
            className={`btn btn-p btn-sm`}
            disabled={pending}
            onClick={() => go(ctl('start'), 'Start this event now? People who are going get their reminder.')}
          >
            <Icon name="play" /> Start now
          </button>
        )}
        {status === 'live' && (
          <button
            type="button"
            className={`btn btn-p btn-sm`}
            disabled={pending}
            onClick={() => go(ctl('end'), 'End this event now?')}
          >
            <Icon name="check" /> End now
          </button>
        )}
        {(status === 'live' || status === 'ended') && (
          <span className="extend">
            <select
              className="field"
              value={minutes}
              aria-label={status === 'live' ? 'Extend by' : 'Reopen for'}
              onChange={(ev) => setMinutes(Number(ev.target.value))}
            >
              {LENGTHS.map(([m, l]) => (
                <option key={m} value={m}>
                  {l}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`btn btn-ol btn-sm`}
              disabled={pending}
              onClick={() => go(ctl('extend', minutes))}
            >
              <Icon name="clock" /> {status === 'live' ? 'Extend' : 'Reopen'}
            </button>
          </span>
        )}
        {status !== 'cancelled' && (
          <button
            type="button"
            className={`btn btn-ol btn-sm`}
            disabled={pending}
            aria-pressed={e.discussionLocked}
            onClick={() => go(ctl(e.discussionLocked ? 'unlock' : 'lock'))}
          >
            <Icon name="lock" /> {e.discussionLocked ? 'Reopen chat' : 'Close chat'}
          </button>
        )}
        <a className={`btn btn-ol btn-sm`} href={`/admin/events?edit=${e.id}`}>
          <Icon name="edit" /> Edit
        </a>
        {status === 'cancelled' ? (
          <button
            type="button"
            className={`btn btn-ol btn-sm`}
            disabled={pending}
            onClick={() => go(() => cancelEventAction(e.id, false))}
          >
            Restore
          </button>
        ) : (
          status !== 'ended' && (
            <button
              type="button"
              className={`btn btn-ol btn-sm`}
              disabled={pending}
              onClick={() =>
                go(
                  () => cancelEventAction(e.id, true),
                  'Cancel this event? RSVPs close and the discussion becomes read-only.',
                )
              }
            >
              Cancel event
            </button>
          )
        )}
        <button
          type="button"
          className={`btn btn-ol btn-sm btn-del`}
          disabled={pending}
          onClick={() => go(del, 'Delete this event and its whole discussion? This can’t be undone.')}
        >
          <Icon name="trash" /> Delete
        </button>
      </div>
      {error && (
        <p className="err small" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** "Open now" for a book-club part that hasn't reached its date. */
export function OpenStageButton({ stageId }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(null);
  return (
    <span className="joinwrap">
      <button
        type="button"
        className="btn btn-ol btn-sm"
        disabled={pending}
        onClick={() => {
          if (!window.confirm('Open this part’s discussion now, before its date?')) return;
          start(async () => {
            const r = await openStageAction(stageId);
            if (r?.error) return setError(r.error);
            router.refresh();
          });
        }}
      >
        <Icon name="lock" /> Open now
      </button>
      {error && <span className="err small">{error}</span>}
    </span>
  );
}
