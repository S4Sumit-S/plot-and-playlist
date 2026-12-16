'use client';
import { useState } from 'react';
import Icon from '../Icon';

/** Clickable ½–5 star rating. Hover previews; the left half of a star gives a half star. */
export default function StarInput({ value, onChange, disabled, size = 30 }) {
  const [hover, setHover] = useState(null);
  const shown = hover ?? value ?? 0;
  const pick = (e, i) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX - r.left < r.width / 2 ? i - 0.5 : i;
  };
  return (
    <span
      className="stars input"
      style={{ '--s': `${size}px` }}
      role="radiogroup"
      aria-label="Your rating"
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          className="st"
          disabled={disabled}
          aria-label={`${i} star${i > 1 ? 's' : ''}`}
          aria-checked={value === i}
          role="radio"
          onMouseMove={(e) => setHover(pick(e, i))}
          onClick={(e) => onChange(pick(e, i))}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') onChange(Math.min(5, (value || 0) + 0.5));
            if (e.key === 'ArrowLeft') onChange(Math.max(0.5, (value || 0.5) - 0.5));
          }}
        >
          <Icon name="star" className="star off" />
          {shown >= i ? (
            <Icon name="star" className="star on" />
          ) : shown >= i - 0.5 ? (
            <span className="halfclip">
              <Icon name="star" className="star on" />
            </span>
          ) : null}
        </button>
      ))}
    </span>
  );
}
