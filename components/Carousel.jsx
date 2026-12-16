'use client';
import { useRef } from 'react';
import Icon from './Icon';

/** Horizontally scrolling row with previous/next buttons. */
export default function Carousel({ children, label }) {
  const row = useRef(null);
  const scroll = (dir) =>
    row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div className="carousel">
      <button className="navbtn l" onClick={() => scroll(-1)} aria-label={`Previous ${label || ''}`.trim()}>
        <Icon name="chevL" />
      </button>
      <div className="row" ref={row}>
        {children}
      </div>
      <button className="navbtn r" onClick={() => scroll(1)} aria-label={`Next ${label || ''}`.trim()}>
        <Icon name="chevR" />
      </button>
    </div>
  );
}
