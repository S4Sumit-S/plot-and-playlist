'use client';
import { useState } from 'react';
import SubmitButton from './SubmitButton';

/** Delete with a confirmation tick-box. */
export default function DeleteTitle({ action, title }) {
  const [ok, setOk] = useState(false);
  return (
    <form action={action} className="danger">
      <b>Delete this title</b>
      <p>
        Removes “{title}” from the catalog, including its genres and adaptation links. Shelves, reviews and
        playlist entries for it will also be removed. This can’t be undone.
      </p>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" name="confirm" value="yes" onChange={(e) => setOk(e.target.checked)} /> Yes,
        delete it permanently
      </label>
      <SubmitButton className="btn btn-danger" busy="Deleting…" disabled={!ok}>
        Delete title
      </SubmitButton>
    </form>
  );
}
