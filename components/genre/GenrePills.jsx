'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../Icon';

/** Genre tabs with back/forward arrows; keeps the selected tab in view. */
export default function GenrePills({ section, genres, active, query = '' }) {
  const row = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  // Which ends of the row can still be scrolled to.
  const update = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ start: el.scrollLeft <= 2, end: el.scrollLeft >= max - 2 });
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const on = el.querySelector('.pill.on');
    if (on) {
      // Centre the selected tab inside the row only (never scroll the page).
      const left = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, left), behavior: 'instant' });
    }
    update();
  }, [active, update]);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [update]);

  const move = (dir) => {
    const el = row.current;
    if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.6), behavior: 'smooth' });
  };

  return (
    <div className={`gpwrap ${edge.start ? 'at-start' : ''} ${edge.end ? 'at-end' : ''}`}>
      <button
        type="button"
        className="gpnext gpprev"
        aria-label="Previous genres"
        disabled={edge.start}
        onClick={() => move(-1)}
      >
        <Icon name="chevL" />
      </button>
      <nav className="gpills" ref={row} aria-label="Genres">
        {genres.map(([g, label]) => (
          <Link
            key={g}
            href={`/${section}/${g}${query}`}
            scroll={false}
            className={`pill ${g === active ? 'on' : ''}`}
            aria-current={g === active ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <button
        type="button"
        className="gpnext"
        aria-label="More genres"
        disabled={edge.end}
        onClick={() => move(1)}
      >
        <Icon name="chevR" />
      </button>
    </div>
  );
}
