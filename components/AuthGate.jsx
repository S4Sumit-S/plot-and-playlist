import Link from 'next/link';
import Icon from './Icon';

/**
 * Shown to signed-out visitors in members-only areas (Playlists, Community): what they're missing,
 * and buttons to log in or create an account that bring them straight back here.
 */
export default function AuthGate({ icon = 'lock', title, text, perks = [], callbackUrl = '/' }) {
  const q = `?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  return (
    <section className="authgate panel" aria-labelledby="authgate-h">
      <div className="ag-art" aria-hidden>
        <span>
          <Icon name={icon} />
        </span>
      </div>
      <div className="ag-body">
        <small className="ag-kicker">
          <Icon name="lock" /> Members only
        </small>
        <h2 id="authgate-h">{title}</h2>
        <p>{text}</p>
        {perks.length > 0 && (
          <ul className="ag-perks">
            {perks.map(([i, t]) => (
              <li key={t}>
                <Icon name={i} />
                {t}
              </li>
            ))}
          </ul>
        )}
        <div className="ag-btns">
          <Link className="btn btn-p" href={`/signup${q}`}>
            Create a free account
          </Link>
          <Link className="btn btn-l" href={`/login${q}`}>
            <Icon name="login" /> Log in
          </Link>
        </div>
        <small className="muted">It takes under a minute, and it’s free.</small>
      </div>
    </section>
  );
}
