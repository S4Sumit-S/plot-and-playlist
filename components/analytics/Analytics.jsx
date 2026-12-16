'use client';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  GA_ID,
  SERVER_EVENTS,
  SERVER_EVENT_COOKIE,
  canTrack,
  cleanPath,
  cleanReferrer,
  cleanTitle,
  consentNow,
  drainQueue,
  isUntracked,
  onConsentChange,
  savedChoice,
  track,
} from '@/lib/analytics';
import ConsentBanner from './ConsentBanner';

/** Events a server action queued in a short-lived cookie (sign-up and new playlists end in a redirect). */
function flushServerEvents() {
  const raw = document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SERVER_EVENT_COOKIE}=`));
  if (!raw) return;
  document.cookie = `${SERVER_EVENT_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
  const value = decodeURIComponent(raw.slice(SERVER_EVENT_COOKIE.length + 1));
  for (const item of value.split(',').slice(0, 5)) {
    const [name, source] = item.split(':');
    if (!Object.hasOwn(SERVER_EVENTS, name)) continue;
    track(name, { ...SERVER_EVENTS[name], ...(source ? { source } : {}) });
  }
}

const subscribe = (cb) => onConsentChange(cb);
// "granted" / "denied", plus whether the visitor has seen and answered the notice.
const getSnapshot = () => `${consentNow()}:${savedChoice() ? 'seen' : 'new'}`;
const getServerSnapshot = () => 'unknown';

/**
 * Sends page views (with cleaned addresses) and shows the analytics notice. The Google tag itself is
 * in the page <head> (app/layout.js). Does nothing at all when no Measurement ID is set.
 */
export default function Analytics() {
  if (!GA_ID) return null;
  return <AnalyticsInner />;
}

function AnalyticsInner() {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [consent, seen] = snap.split(':');
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const firstReferrer = useRef(true);

  // One page view per page, with the cleaned address and title.
  useEffect(() => {
    if (consent === 'unknown') return;
    // Off for admin pages and for anyone who turned analytics off.
    const off = consent !== 'granted' || isUntracked(pathname);
    window[`ga-disable-${GA_ID}`] = off;
    if (off) {
      // Not sending, but tidy up any queued server event so it can't be sent later.
      if (consent === 'denied') flushServerEvents();
      return;
    }
    drainQueue();
    // Wait a moment so the new page's <title> is in place.
    const t = setTimeout(() => {
      if (!canTrack() || typeof window.gtag !== 'function') return;
      const origin = window.location.origin;
      const fields = {
        page_location: `${origin}${cleanPath(pathname, search)}`,
        page_title: cleanTitle(pathname, document.title),
        page_referrer: firstReferrer.current ? cleanReferrer(document.referrer, origin) : '',
      };
      firstReferrer.current = false;
      // "set" makes every event on this page carry the cleaned address, not the real one.
      window.gtag('set', fields);
      window.gtag('event', 'page_view', fields);
      flushServerEvents();
    }, 150);
    return () => clearTimeout(t);
  }, [consent, pathname, search]);

  return <ConsentBanner consent={consent} seen={seen === 'seen'} />;
}
