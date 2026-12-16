'use client';
import { useState } from 'react';

export default function DeletePlaylist({ action, name }) {
  const [sure, setSure] = useState(false);
  return (
    <form action={action} className="dangerzone panel box">
      <b>Delete this playlist</b>
      <p className="muted small">
        “{name}” and its notes will be gone for good. The titles themselves stay on the site.
      </p>
      <label className="check">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />{' '}
        <span>Yes, delete it</span>
      </label>
      <button className="btn btn-danger" disabled={!sure}>
        Delete playlist
      </button>
    </form>
  );
}
