'use client';
import { useActionState } from 'react';
import { THEMES } from '@/lib/playlist-themes';
import { ICON_PATHS } from '@/components/icon-paths';

/** Name, description, cover and privacy. Used by the create dialog and the edit page. */
export default function PlaylistForm({
  action,
  initial = {},
  submitLabel = 'Create playlist',
  hidden = {},
  onDone,
  canPublish = true,
  children,
}) {
  const [state, formAction, pending] = useActionState(async (prev, fd) => {
    const r = await action(prev, fd);
    if (r?.ok && onDone) onDone(r);
    return r;
  }, null);
  const e = state?.errors || {};
  const v = state?.values || initial;
  const theme = v.theme || initial.theme || THEMES[0].key;
  return (
    <form action={formAction} className="plform" key={state?.n}>
      {Object.entries(hidden).map(([k, val]) => (
        <input key={k} type="hidden" name={k} value={val} />
      ))}
      {e.form && (
        <p className="err" role="alert">
          {e.form}
        </p>
      )}
      <label>
        Name
        <input
          className="field"
          name="name"
          required
          maxLength={60}
          defaultValue={v.name}
          placeholder="e.g. Rainy Sunday Stories"
          autoFocus
        />
        {e.name && <span className="ferr">{e.name}</span>}
      </label>
      <label>
        Description <small>(optional)</small>
        <textarea
          className="field"
          name="description"
          maxLength={400}
          rows={2}
          defaultValue={v.description || ''}
          placeholder="What ties these stories together?"
        />
        {e.description && <span className="ferr">{e.description}</span>}
      </label>
      <fieldset className="themes">
        <legend>Cover</legend>
        {THEMES.map((t) => (
          <label key={t.key} className="swatch" title={t.label}>
            <input type="radio" name="theme" value={t.key} defaultChecked={t.key === theme} />
            <span style={{ background: t.background }}>
              <svg
                viewBox="0 0 24 24"
                aria-hidden
                dangerouslySetInnerHTML={{
                  __html: Object.hasOwn(ICON_PATHS, t.art) ? ICON_PATHS[t.art] : '',
                }}
              />
            </span>
            <span className="vh">{t.label}</span>
          </label>
        ))}
      </fieldset>
      {canPublish || v.isPublic === true ? (
        <label className="check">
          <input
            type="checkbox"
            name="isPublic"
            defaultChecked={v.isPublic === undefined ? true : v.isPublic === true}
          />
          <span>
            <b>Public</b>
            <small className="muted">Anyone can see and like it. Untick to keep it just for you.</small>
          </span>
        </label>
      ) : (
        <label className="check">
          <input type="checkbox" name="isPublic" disabled />
          <span>
            <b>Public</b>
            <small className="muted">
              Confirm your email to share playlists publicly. For now it stays just for you.
            </small>
          </span>
        </label>
      )}
      {e.isPublic && <span className="ferr">{e.isPublic}</span>}
      <div className="plform-actions">
        {children}
        <button className="btn btn-p" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
