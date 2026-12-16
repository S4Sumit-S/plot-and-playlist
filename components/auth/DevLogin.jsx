import { devSignIn } from '@/app/actions/auth';

/** Development-only quick login, shown when AUTH_DEV_LOGIN=true and not in production. */
export default function DevLogin({ callbackUrl }) {
  return (
    <details className="devbox">
      <summary>
        <b>Developer login</b> <small>(only on your computer)</small>
      </summary>
      <form action={devSignIn}>
        <small style={{ display: 'block', color: 'var(--muted)' }}>
          Any email signs you in as that user, no password. Turn it off by removing AUTH_DEV_LOGIN from .env.
        </small>
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <input
          className="field"
          type="email"
          name="email"
          required
          placeholder="reader@example.com"
          aria-label="Developer login email"
        />
        <input
          className="field"
          name="name"
          placeholder="Display name (optional)"
          aria-label="Developer login name"
        />
        <button className="btn btn-l wide" style={{ marginTop: 12 }}>
          Sign in without a password
        </button>
      </form>
    </details>
  );
}
