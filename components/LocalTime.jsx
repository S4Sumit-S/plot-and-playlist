'use client';
import { useSyncExternalStore } from 'react';

const FORMATS = {
  datetime: { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  day: { weekday: 'short', day: 'numeric', month: 'short' },
  time: { hour: 'numeric', minute: '2-digit' },
  month: { month: 'short' },
  dom: { day: '2-digit' },
};

const noop = () => () => {};
/** True in the browser, false while rendering on the server (and during hydration). */
export const useIsClient = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

/**
 * A date shown in the reader's own time zone. The server doesn't know it, so the first paint uses
 * UTC and the browser swaps in local time straight away. `utc` keeps calendar dates as they are.
 */
export default function LocalTime({ iso, format = 'datetime', zone = false, utc = false }) {
  const client = useIsClient();
  const opts = FORMATS[format] || FORMATS.datetime;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const local = client && !utc;
  const text = local
    ? d.toLocaleString(undefined, { ...opts, ...(zone ? { timeZoneName: 'short' } : {}) })
    : d.toLocaleString('en-GB', { ...opts, timeZone: 'UTC' });
  return <time dateTime={d.toISOString()}>{text}</time>;
}
