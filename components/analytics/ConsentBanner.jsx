'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { OPEN_SETTINGS_EVENT, setConsent } from '@/lib/analytics';

/**
 * Tells visitors that Google Analytics is on, with an equally easy way to turn it off. Shown until
 * they choose, and again from "Cookie settings" in the footer.
 */
export default function ConsentBanner({ consent, seen }) {
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const open = () => setReopened(true);
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
  }, []);

  if (consent === 'unknown') return null;
  // Browsers with Global Privacy Control are already off; no need to ask.
  if (!reopened && (seen || consent === 'denied')) return null;

  const on = consent === 'granted';
  const choose = (v) => {
    setConsent(v);
    setReopened(false);
  };
  return (
    <section className="consent" role="region" aria-label="Analytics notice">
      <p>
        <b>We count visits with Google Analytics.</b> It uses cookies to see which pages and features people
        use, so we can make the site better. We never send your name, email, username or anything you write.{' '}
        <Link href="/cookies">What we collect</Link>
      </p>
      {reopened && (
        <p className="consent-now">
          Right now: <b>{on ? 'On' : 'Off'}</b>
        </p>
      )}
      <div className="consent-btns">
        <button type="button" className="btn" onClick={() => choose('denied')}>
          Turn off
        </button>
        <button type="button" className="btn" onClick={() => choose('granted')}>
          {on ? 'OK' : 'Turn on'}
        </button>
      </div>
    </section>
  );
}
