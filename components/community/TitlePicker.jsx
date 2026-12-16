'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';

const iconFor = (type) => (type === 'Book' ? 'book' : type === 'Series' ? 'tv' : 'film');

/** Search box for linking a post to books, movies and series (up to `max`). `value` is a list. */
export default function TitlePicker({ value = [], onChange, max = 5 }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const chosen = new Set(value.map((t) => t.id));

  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => setResults(d.results || []))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const add = (r) => {
    if (!chosen.has(r.id) && value.length < max)
      onChange([...value, { id: r.id, title: r.title, type: r.type }]);
    setQ('');
    setResults([]);
  };

  return (
    <div className="tpick-wrap">
      {value.length > 0 && (
        <ul className="tpick-chips" aria-label="Linked titles">
          {value.map((t) => (
            <li key={t.id} className="tpick-chosen">
              <Icon name={iconFor(t.type)} />
              <span>
                <b>{t.title}</b> <small className="muted">{t.type}</small>
              </span>
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x.id !== t.id))}
                aria-label={`Unlink ${t.title}`}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.length < max ? (
        <div className="tpick">
          <input
            className="field"
            type="search"
            placeholder={value.length ? 'Add another title…' : 'Search for a book, movie or series…'}
            value={q}
            aria-label={value.length ? 'Link more titles' : 'Link a title'}
            onChange={(e) => {
              setQ(e.target.value);
              if (!e.target.value.trim()) setResults([]);
            }}
            onKeyDown={(e) => {
              // Enter picks the first match instead of sending the form
              if (e.key === 'Enter') {
                e.preventDefault();
                const first = results.find((r) => !chosen.has(r.id));
                if (first) add(first);
              }
            }}
          />
          {q.trim() && results.length > 0 && (
            <ul className="tpick-list" role="listbox" aria-label="Matching titles">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={chosen.has(r.id)}
                    disabled={chosen.has(r.id)}
                    onClick={() => add(r)}
                  >
                    <b>{r.title}</b>{' '}
                    <small className="muted">
                      {r.type} · {r.creator}
                      {chosen.has(r.id) && ' · already linked'}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="muted small">That’s the most you can link ({max}). Remove one to add another.</p>
      )}
    </div>
  );
}
