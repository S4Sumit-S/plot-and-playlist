'use client';
import { useState } from 'react';

export default function DeleteAccount({ username, action, needsPassword }) {
  const [text, setText] = useState('');
  const [password, setPassword] = useState('');
  const ok = text.trim().toLowerCase() === username && (!needsPassword || password.length > 0);
  return (
    <form action={action} className="deleteform">
      <label>
        <span>
          Type <b>{username}</b> to confirm
        </span>
        <input name="confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </label>
      {needsPassword && (
        <label>
          <span>Your password</span>
          <input
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
      )}
      <button className="btn btn-danger" type="submit" disabled={!ok}>
        Delete my account
      </button>
    </form>
  );
}
