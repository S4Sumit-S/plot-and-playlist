'use client';
import { OPEN_SETTINGS_EVENT } from '@/lib/analytics';

/** Footer link that opens the cookie choice again. */
export default function CookieSettingsButton() {
  return (
    <button
      type="button"
      className="linkish"
      onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}
    >
      Cookie settings
    </button>
  );
}
