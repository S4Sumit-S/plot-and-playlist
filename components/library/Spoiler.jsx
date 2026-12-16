'use client';
import { useState } from 'react';

/** Blurs spoiler text until clicked. */
export default function Spoiler({ children }) {
  const [shown, setShown] = useState(false);
  if (shown) return <p className="rv-body">{children}</p>;
  return (
    <button className="spoiler-btn" onClick={() => setShown(true)}>
      <span className="rv-body spoiler">{children}</span>
      <span className="spoiler-tag">Contains spoilers · click to reveal</span>
    </button>
  );
}
