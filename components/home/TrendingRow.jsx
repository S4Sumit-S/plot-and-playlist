'use client';
import { useState } from 'react';
import Carousel from '../Carousel';
import Icon from '../Icon';
import Link from 'next/link';
import Cover from '../Cover';

const TABS = [
  ['all', 'All'],
  ['Book', 'Books'],
  ['Movie', 'Movies'],
  ['Series', 'Series'],
];

/** "Trending Now" with All / Books / Movies / Series filters. */
export default function TrendingRow({ items }) {
  const [tab, setTab] = useState('all');
  const shown = items.filter((t) => tab === 'all' || t.type === tab);
  return (
    <>
      <div className="sec-head">
        <h2 className="h2">
          <Icon name="trend" /> Trending Now
        </h2>
        <div className="sp" />
        <div className="tabs" role="tablist">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              className={`pill ${tab === k ? 'on' : ''}`}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="sp" />
        <Link className="link" href="/movies">
          View All <Icon name="arrowR" />
        </Link>
      </div>
      <Carousel label="trending">
        {shown.map((t) => (
          <Link key={t.id} className="tc" href={`/title/${t.slug}`} prefetch={false}>
            <Cover title={t} />
            <div className="meta">
              <Icon name="star" className="star" /> <b>{t.rating.toFixed(1)}</b> | {t.type}
            </div>
          </Link>
        ))}
      </Carousel>
    </>
  );
}
