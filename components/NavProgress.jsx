'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * A thin bar at the top of the window that starts the moment you click a link and finishes when the
 * new page arrives (the current page also dims slightly meanwhile), so there's always feedback,
 * even on a slow connection.
 */
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState('idle'); // idle → loading → done
  const timers = useRef([]);
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // Start on clicks of links that go to another page of this site
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      clear();
      setState('loading');
      document.documentElement.dataset.navigating = '';
      timers.current.push(
        setTimeout(() => {
          setState('done');
          delete document.documentElement.dataset.navigating;
        }, 10000), // never get stuck
      );
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // Finish when the address changes (the new page has rendered)
  useEffect(() => {
    clear();
    delete document.documentElement.dataset.navigating;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((s) => (s === 'loading' ? 'done' : s));
    timers.current.push(setTimeout(() => setState('idle'), 450));
    return clear;
  }, [pathname, search]);

  return <div className={`navbar-progress ${state}`} aria-hidden />;
}
