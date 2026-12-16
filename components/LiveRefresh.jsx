'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** While something is live, quietly refreshes the page's data every `seconds` (only while the tab is visible). */
export default function LiveRefresh({ active, seconds = 10 }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const t = setInterval(tick, seconds * 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, seconds, router]);
  return null;
}
