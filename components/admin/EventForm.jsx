'use client';
import { useState, useTransition } from 'react';
import { useIsClient } from '@/components/LocalTime';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import TitlePicker from '@/components/community/TitlePicker';
import { saveEventAction } from '@/app/community/actions';

const KINDS = [
  ['watch-along', 'Watch-along'],
  ['read-along', 'Read-along'],
  ['book-club', 'Book club (with a reading schedule)'],
  ['release', 'Release day'],
  ['discussion', 'Discussion'],
];

// <input type="datetime-local"> works in the browser's own time zone.
const toInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromInput = (v) => (v ? new Date(v).toISOString() : null);

/** Create or edit an event (moderators and admins). Times use the browser's clock, so it renders there. */
export default function EventForm(props) {
  const client = useIsClient();
  if (!client) return <div className="panel box muted">Loading form…</div>;
  return <Form key={props.event?.id || 'new'} {...props} />;
}

function Form({ event = null, clubs = [] }) {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const [f, setF] = useState(() => ({
    name: event?.name || '',
    subtitle: event?.subtitle || '',
    description: event?.description || '',
    kind: event?.kind || 'watch-along',
    startsAt: toInput(event?.startsAt),
    endsAt: toInput(event?.endsAt),
    clubId: event?.club?.id || '',
    titles: event?.title ? [{ id: event.title.id, title: event.title.title, type: event.title.type }] : [],
    stages: (event?.stages || []).map((s) => ({ id: s.id, label: s.label, opensAt: toInput(s.opensAt) })),
  }));

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setStage = (i, k, v) =>
    setF({ ...f, stages: f.stages.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });

  const submit = (e) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveEventAction(event?.id || null, {
        name: f.name,
        subtitle: f.subtitle,
        description: f.description,
        kind: f.kind,
        startsAt: fromInput(f.startsAt),
        endsAt: fromInput(f.endsAt),
        clubId: f.clubId || null,
        titleId: f.titles[0]?.id || null,
        stages:
          f.kind === 'book-club'
            ? f.stages.map((s) => ({ id: s.id || null, label: s.label, opensAt: fromInput(s.opensAt) }))
            : [],
      });
      if (r?.error) return setError(r.error);
      router.push(`/community/events/${r.id}`);
    });
  };

  return (
    <form className="panel box adminform evform" onSubmit={submit}>
      <h2 className="h2">{event ? 'Edit event' : 'New event'}</h2>
      <label>
        Name
        <input
          className="field"
          value={f.name}
          onChange={set('name')}
          maxLength={120}
          required
          placeholder="Watch-along: Pride & Prejudice (2005)"
        />
      </label>
      <label>
        Short line <span className="flabel-opt">(optional)</span>
        <input
          className="field"
          value={f.subtitle}
          onChange={set('subtitle')}
          maxLength={160}
          placeholder="Press play together at 8pm"
        />
      </label>
      <div className="frow">
        <label>
          Type
          <select className="field" value={f.kind} onChange={set('kind')}>
            {KINDS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hosted by a club <span className="flabel-opt">(optional)</span>
          <select className="field" value={f.clubId} onChange={set('clubId')}>
            <option value="">No club</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="frow">
        <label>
          Starts
          <input
            className="field"
            type="datetime-local"
            value={f.startsAt}
            onChange={set('startsAt')}
            required
          />
        </label>
        <label>
          Ends <span className="flabel-opt">(optional: 3 hours if empty)</span>
          <input className="field" type="datetime-local" value={f.endsAt} onChange={set('endsAt')} />
        </label>
      </div>
      <p className="hint">Times are in your time zone; everyone else sees them in theirs.</p>
      <div className="flabel-block">
        <span>
          Book, movie or series <span className="flabel-opt">(optional)</span>
        </span>
        <TitlePicker value={f.titles} onChange={(titles) => setF({ ...f, titles })} max={1} />
      </div>
      <label>
        Description <span className="flabel-opt">(optional)</span>
        <textarea
          className="field"
          rows={4}
          value={f.description}
          onChange={set('description')}
          maxLength={3000}
        />
      </label>

      {f.kind === 'book-club' && (
        <fieldset className="stagesedit">
          <legend>Reading schedule</legend>
          <p className="hint">
            Each part gets its own discussion, which opens on its date (between the event’s start and end).
            Removing a part deletes its discussion.
          </p>
          {f.stages.map((s, i) => (
            <div key={s.id || `new-${i}`} className="frow stagerow">
              <label>
                Part {i + 1}
                <input
                  className="field"
                  value={s.label}
                  maxLength={120}
                  required
                  placeholder="Chapters 1–8"
                  onChange={(e) => setStage(i, 'label', e.target.value)}
                />
              </label>
              <label>
                Opens
                <input
                  className="field"
                  type="datetime-local"
                  value={s.opensAt}
                  required
                  onChange={(e) => setStage(i, 'opensAt', e.target.value)}
                />
              </label>
              <button
                type="button"
                className="iconbtn"
                aria-label={`Remove part ${i + 1}`}
                onClick={() => setF({ ...f, stages: f.stages.filter((_, j) => j !== i) })}
              >
                <Icon name="trash" />
              </button>
            </div>
          ))}
          {f.stages.length < 12 && (
            <button
              type="button"
              className="btn btn-ol btn-sm"
              onClick={() => setF({ ...f, stages: [...f.stages, { label: '', opensAt: f.startsAt }] })}
            >
              <Icon name="plus" /> Add a part
            </button>
          )}
        </fieldset>
      )}

      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="row-end">
        <a className="linkbtn" href="/admin/events">
          Cancel
        </a>
        <button className="btn btn-p" disabled={pending}>
          {pending ? 'Saving…' : event ? 'Save changes' : 'Create event'}
        </button>
      </div>
    </form>
  );
}
