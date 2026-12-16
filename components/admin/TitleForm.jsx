'use client';
import { useActionState, useState } from 'react';
import Cover from '../Cover';
import SubmitButton from './SubmitButton';

const TYPES = [
  ['BOOK', 'Book'],
  ['MOVIE', 'Movie'],
  ['SERIES', 'Series'],
];

/** Add / edit form for a title, with a live cover preview. */
export default function TitleForm({ action, initial, genres, fonts, motifs }) {
  const [state, formAction] = useActionState(action, { errors: {}, values: null, n: 0 });
  // Remount the fields after each failed save so they show exactly what was submitted.
  return (
    <TitleFields
      key={state.n}
      formAction={formAction}
      v={state.values || initial}
      e={state.errors || {}}
      genres={genres}
      fonts={fonts}
      motifs={motifs}
    />
  );
}

function TitleFields({ formAction, v, e, genres, fonts, motifs }) {
  const [preview, setPreview] = useState({
    title: v.title || 'Title',
    creator: v.creator || '',
    coverUrl: v.coverUrl || '',
    colors: [v.color1, v.color2],
    font: v.coverFont,
    motif: v.coverMotif,
  });
  const [checked, setChecked] = useState(new Set(Array.isArray(v.genres) ? v.genres : []));
  const upd = (k) => (ev) => setPreview((p) => ({ ...p, [k]: ev.target.value }));
  const err = (k) => e[k] && <small className="ferr">{e[k]}</small>;

  return (
    <form action={formAction} className="tform">
      {Object.keys(e).length > 0 && (
        <div className="err" role="alert">
          Please fix the highlighted fields.
        </div>
      )}
      <div className="tform-grid">
        <div className="tform-main">
          <label>
            Title *
            <input name="title" defaultValue={v.title} required maxLength={200} onChange={upd('title')} />
            {err('title')}
          </label>
          <div className="row2">
            <label>
              Type *
              <select name="type" defaultValue={v.type}>
                {TYPES.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Year
              <input name="year" type="number" min="1000" max="2100" defaultValue={v.year ?? ''} />
              {err('year')}
            </label>
          </div>
          <label>
            Author / director *
            <input
              name="creator"
              defaultValue={v.creator}
              required
              maxLength={200}
              onChange={upd('creator')}
            />
            {err('creator')}
          </label>

          <fieldset>
            <legend>Genres * (tick all that apply, then choose the main one)</legend>
            <div className="gchecks">
              {genres.map(([slug, label]) => (
                <label key={slug} className={`gcheck ${checked.has(slug) ? 'on' : ''}`}>
                  <input
                    type="checkbox"
                    name="genres"
                    value={slug}
                    checked={checked.has(slug)}
                    onChange={(ev) => {
                      const n = new Set(checked);
                      if (ev.target.checked) n.add(slug);
                      else n.delete(slug);
                      setChecked(n);
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
            {err('genres')}
            <label style={{ marginTop: 10 }}>
              Main genre (decides the page theme)
              <select name="primaryGenre" defaultValue={v.primaryGenre}>
                {genres
                  .filter(([slug]) => checked.has(slug) || slug === v.primaryGenre)
                  .map(([slug, label]) => (
                    <option key={slug} value={slug}>
                      {label}
                    </option>
                  ))}
              </select>
              {err('primaryGenre')}
            </label>
          </fieldset>

          <label>
            Synopsis
            <textarea name="synopsis" rows={6} maxLength={4000} defaultValue={v.synopsis ?? ''} />
            {err('synopsis')}
          </label>
          <div className="row2">
            <label>
              Rating (books out of 5, screen out of 10)
              <input
                name="baseRating"
                type="number"
                step="0.1"
                min="0"
                max="10"
                defaultValue={v.baseRating ?? ''}
              />
              {err('baseRating')}
            </label>
            <label>
              ISBN (books)
              <input name="isbn" defaultValue={v.isbn ?? ''} maxLength={20} />
            </label>
            <label>
              TMDB id (movies & series)
              <input name="tmdbId" type="number" defaultValue={v.tmdbId ?? ''} />
              {err('tmdbId')}
            </label>
          </div>
        </div>

        <aside className="tform-side">
          <div className="tform-cover">
            <Cover
              title={{ id: 'preview', ...preview, coverUrl: preview.coverUrl || null }}
              key={preview.coverUrl}
            />
          </div>
          <label>
            Cover image address
            <input
              name="coverUrl"
              defaultValue={v.coverUrl ?? ''}
              placeholder="https://…"
              onChange={upd('coverUrl')}
            />
            {err('coverUrl')}
            <small className="hint">Leave empty to use the designed cover below.</small>
          </label>
          <div className="row2">
            <label>
              Colour 1
              <input
                type="color"
                name="color1"
                defaultValue={v.color1}
                onChange={(ev) => setPreview((p) => ({ ...p, colors: [ev.target.value, p.colors[1]] }))}
              />
            </label>
            <label>
              Colour 2
              <input
                type="color"
                name="color2"
                defaultValue={v.color2}
                onChange={(ev) => setPreview((p) => ({ ...p, colors: [p.colors[0], ev.target.value] }))}
              />
            </label>
          </div>
          <label>
            Title font
            <select name="coverFont" defaultValue={v.coverFont} onChange={upd('font')}>
              {fonts.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Emblem
            <select name="coverMotif" defaultValue={v.coverMotif} onChange={upd('motif')}>
              {motifs.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </aside>
      </div>
      <div className="tform-actions">
        <SubmitButton busy="Saving…">Save title</SubmitButton>
      </div>
    </form>
  );
}
