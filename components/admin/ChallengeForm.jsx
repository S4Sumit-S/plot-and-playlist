'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { saveChallengeAction } from '@/app/community/actions';

const KINDS = [
  ['titles', 'Finish titles'],
  ['pairs', 'Finish a book and its adaptation (bingo squares)'],
  ['genres', 'Finish titles from different genres'],
  ['reviews', 'Write reviews'],
];
const ICONS = [
  'trophy',
  'book',
  'film',
  'tv',
  'popcorn',
  'layers',
  'globe',
  'ghost',
  'heart',
  'star',
  'sparkle',
  'moon',
  'compass',
  'cal',
];
const COLOURS = [
  ['#e9b8b0', '#c97a74'],
  ['#4a1a20', '#2a0c10'],
  ['#2f6f68', '#123a36'],
  ['#6b4fc8', '#2a1a5a'],
  ['#3a3a3a', '#111111'],
  ['#e08a2a', '#8a2a10'],
  ['#e6a020', '#b0600a'],
  ['#c2284a', '#7a1530'],
  ['#2a6ab0', '#10305a'],
  ['#f08aa0', '#c2284a'],
];
const grad = ([a, b]) => `linear-gradient(110deg,${a},${b})`;
const day = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');

/** Create or edit a challenge (moderators and admins). */
export default function ChallengeForm({ challenge = null, genres = [] }) {
  const router = useRouter();
  const c = challenge;
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const [f, setF] = useState(() => ({
    name: c?.name || '',
    description: c?.description || '',
    kind: c?.kind || 'titles',
    goal: c?.goal || 5,
    unit: c?.unit || 'titles',
    types: c?.types || [],
    genre: c?.genre || '',
    needsRating: Boolean(c?.needsRating),
    dailyCap: c?.dailyCap || 3,
    timing: c?.startsAt || c?.endsAt ? 'fixed' : c && !c.durationDays ? 'always' : 'personal',
    durationDays: c?.durationDays || 30,
    startsAt: day(c?.startsAt),
    // The end is stored as the moment after the last day; show the last day itself.
    endsAt: c?.endsAt ? day(new Date(new Date(c.endsAt).getTime() - 43_200_000)) : '',
    icon: c?.icon || 'trophy',
    background: c?.background || grad(COLOURS[3]),
    isHidden: Boolean(c?.isHidden),
  }));

  const set = (k) => (e) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleType = (t) =>
    setF({ ...f, types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] });

  const submit = (e) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveChallengeAction(c?.id || null, {
        ...f,
        goal: Number(f.goal),
        dailyCap: Number(f.dailyCap),
        durationDays: f.timing === 'personal' ? Number(f.durationDays) : null,
        // Calendar dates, in UTC: from the start of the first day to the end of the last.
        startsAt: f.timing === 'fixed' && f.startsAt ? `${f.startsAt}T00:00:00.000Z` : null,
        endsAt:
          f.timing === 'fixed' && f.endsAt
            ? new Date(new Date(`${f.endsAt}T00:00:00.000Z`).getTime() + 86_400_000).toISOString()
            : null,
        genre: f.kind === 'titles' ? f.genre || null : null,
      });
      if (r?.error) return setError(r.error);
      router.push(`/community/challenges/${r.slug}`);
    });
  };

  return (
    <form className="panel box adminform" onSubmit={submit}>
      <h2 className="h2">{c ? 'Edit challenge' : 'New challenge'}</h2>
      <div className="chal compact preview" style={{ background: f.background }} aria-hidden="true">
        <span className="art">
          <Icon name={f.icon} />
        </span>
        <h4>{f.name || 'Challenge name'}</h4>
        <div className="chal-sub">
          Goal: {f.goal} {f.unit}
        </div>
      </div>
      <label>
        Name
        <input className="field" value={f.name} onChange={set('name')} maxLength={80} required />
      </label>
      <label>
        Description <span className="flabel-opt">(optional)</span>
        <textarea
          className="field"
          rows={2}
          value={f.description}
          onChange={set('description')}
          maxLength={400}
        />
      </label>
      <label>
        What counts
        <select className="field" value={f.kind} onChange={set('kind')}>
          {KINDS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {(f.kind === 'titles' || f.kind === 'genres') && (
        <div className="flabel-block">
          <span>Which kinds (none ticked = all)</span>
          <div className="row-start">
            {[
              ['BOOK', 'Books'],
              ['MOVIE', 'Movies'],
              ['SERIES', 'Series'],
            ].map(([t, l]) => (
              <label key={t} className="check inline">
                <input type="checkbox" checked={f.types.includes(t)} onChange={() => toggleType(t)} /> {l}
              </label>
            ))}
          </div>
        </div>
      )}
      {f.kind === 'titles' && (
        <div className="frow">
          <label>
            Genre <span className="flabel-opt">(optional)</span>
            <select className="field" value={f.genre} onChange={set('genre')}>
              <option value="">Any genre</option>
              {genres.map(([g, l]) => (
                <option key={g} value={g}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="check inline">
            <input type="checkbox" checked={f.needsRating} onChange={set('needsRating')} /> Only counts once
            rated
          </label>
        </div>
      )}
      <div className="frow">
        <label>
          Goal
          <input
            className="field"
            type="number"
            min={1}
            max={1000}
            value={f.goal}
            onChange={set('goal')}
            required
          />
        </label>
        <label>
          Counted as
          <input
            className="field"
            value={f.unit}
            onChange={set('unit')}
            maxLength={20}
            placeholder="books"
            required
          />
        </label>
        <label>
          Daily limit
          <input
            className="field"
            type="number"
            min={1}
            max={50}
            value={f.dailyCap}
            onChange={set('dailyCap')}
          />
        </label>
      </div>
      <label>
        When it runs
        <select className="field" value={f.timing} onChange={set('timing')}>
          <option value="personal">A set number of days from when each member joins</option>
          <option value="fixed">Fixed dates for everyone</option>
          <option value="always">No deadline (everything on their shelves counts)</option>
        </select>
      </label>
      {f.timing === 'personal' && (
        <label>
          Days
          <input
            className="field"
            type="number"
            min={1}
            max={366}
            value={f.durationDays}
            onChange={set('durationDays')}
            required
          />
        </label>
      )}
      {f.timing === 'fixed' && (
        <div className="frow">
          <label>
            First day
            <input className="field" type="date" value={f.startsAt} onChange={set('startsAt')} required />
          </label>
          <label>
            Last day
            <input className="field" type="date" value={f.endsAt} onChange={set('endsAt')} required />
          </label>
        </div>
      )}
      <div className="flabel-block">
        <span>Icon</span>
        <div className="pickrow">
          {ICONS.map((i) => (
            <button
              type="button"
              key={i}
              className={`pickic ${f.icon === i ? 'on' : ''}`}
              aria-label={i}
              aria-pressed={f.icon === i}
              onClick={() => setF({ ...f, icon: i })}
            >
              <Icon name={i} />
            </button>
          ))}
        </div>
      </div>
      <div className="flabel-block">
        <span>Colour</span>
        <div className="pickrow">
          {COLOURS.map((pair) => (
            <button
              type="button"
              key={pair[0]}
              className={`pickcol ${f.background === grad(pair) ? 'on' : ''}`}
              style={{ background: grad(pair) }}
              aria-label={`Colour ${pair[0]}`}
              aria-pressed={f.background === grad(pair)}
              onClick={() => setF({ ...f, background: grad(pair) })}
            />
          ))}
        </div>
      </div>
      <label className="check inline">
        <input type="checkbox" checked={f.isHidden} onChange={set('isHidden')} /> Hidden (only staff can see
        it)
      </label>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="row-end">
        <a className="linkbtn" href="/admin/challenges">
          Cancel
        </a>
        <button className="btn btn-p" disabled={pending}>
          {pending ? 'Saving…' : c ? 'Save changes' : 'Create challenge'}
        </button>
      </div>
    </form>
  );
}
