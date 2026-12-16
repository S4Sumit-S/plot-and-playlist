'use client';
import { useActionState } from 'react';
import { saveProfile } from '@/app/u/actions';

export default function ProfileForm({ user }) {
  const [state, action, pending] = useActionState(saveProfile, { errors: {}, values: user, n: 0 });
  const v = state.values || user;
  const err = state.errors || {};
  return (
    <form action={action} className="pform" key={state.n}>
      <label>
        Name
        <input name="name" defaultValue={v.name} maxLength={60} required />
        {err.name && <span className="ferr">{err.name}</span>}
      </label>
      <label>
        Username
        <span className="prefix">
          <i>/u/</i>
          <input
            name="username"
            defaultValue={v.username}
            maxLength={24}
            required
            autoCapitalize="none"
            spellCheck={false}
          />
        </span>
        <small className="muted">
          3–24 characters: lowercase letters, numbers and _. Changing it changes your profile link.
        </small>
        {err.username && <span className="ferr">{err.username}</span>}
      </label>
      <label>
        Bio
        <textarea
          name="bio"
          defaultValue={v.bio}
          maxLength={280}
          rows={3}
          placeholder="A line or two about what you love"
        />
        {err.bio && <span className="ferr">{err.bio}</span>}
      </label>
      <label>
        Location
        <input name="location" defaultValue={v.location} maxLength={80} placeholder="e.g. Mumbai, India" />
        {err.location && <span className="ferr">{err.location}</span>}
      </label>
      <label className="check">
        <input
          type="checkbox"
          name="isPrivate"
          defaultChecked={v.isPrivate === true || v.isPrivate === 'on'}
        />
        <span>
          <b>Private profile</b>
          <small className="muted">
            Only you can see your lists and history. Reviews you write still appear on each title’s page.
          </small>
        </span>
      </label>
      <button className="btn btn-p" type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}
