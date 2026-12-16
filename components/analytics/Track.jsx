'use client';
import { useEffect, useRef } from 'react';
import { track, typeOf } from '@/lib/analytics';

/** Sends one event when this part of the page appears (once per page). Renders nothing. */
export function TrackOnMount({ event, params }) {
  const key = `${event}:${JSON.stringify(params || {})}`;
  const sent = useRef(null);
  useEffect(() => {
    if (sent.current === key) return;
    sent.current = key;
    track(event, params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

const SLUG = /^\/title\/([a-z0-9][a-z0-9-]*)\/?$/;

/**
 * Wraps a list of recommendations: "view_item_list" once when it scrolls into view, and
 * "select_content" when one of its titles is clicked. Doesn't change the layout.
 */
export function RecoList({ list, count, children }) {
  const box = useRef(null);
  useEffect(() => {
    const first = box.current?.firstElementChild;
    if (!first || !count) return;
    if (typeof IntersectionObserver === 'undefined') {
      track('view_item_list', { list_name: list, item_count: count });
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        track('view_item_list', { list_name: list, item_count: count });
        io.disconnect();
      }
    });
    io.observe(first);
    return () => io.disconnect();
  }, [list, count]);
  const onClick = (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || !box.current?.contains(a)) return;
    const m = SLUG.exec(new URL(a.href, window.location.href).pathname);
    if (m) track('select_content', { list_name: list, item_id: m[1], content_type: typeOf(a.dataset.type) });
  };
  return (
    <div ref={box} style={{ display: 'contents' }} onClick={onClick}>
      {children}
    </div>
  );
}

/** "Where to read / watch" links: counts which service was clicked. */
export function WhereToClicks({ type, slug, children }) {
  const onClick = (e) => {
    const a = e.target.closest?.('a[data-provider]');
    if (a)
      track('where_to_click', { provider: a.dataset.provider, content_type: typeOf(type), item_id: slug });
  };
  return (
    <div style={{ display: 'contents' }} onClick={onClick} onAuxClick={onClick}>
      {children}
    </div>
  );
}
