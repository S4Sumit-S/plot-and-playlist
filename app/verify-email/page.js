import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import ConfirmEmailForm from '@/components/auth/ConfirmEmailForm';
import ResendVerification from '@/components/auth/ResendVerification';
import { findVerification } from '@/services/email-verification';
import { getCurrentUser } from '@/lib/session';
import { TrackOnMount } from '@/components/analytics/Track';

// The link's code must never be passed on to other sites.
export const metadata = { title: 'Confirm your email', robots: { index: false }, referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

export default async function VerifyEmailPage({ searchParams }) {
  const { token, confirmed } = await searchParams;
  const [row, user] = await Promise.all([findVerification(token), getCurrentUser()]);

  if (confirmed === '1')
    return (
      <AuthShell>
        <TrackOnMount event="email_confirmed" />
        <h2>Email confirmed</h2>
        <div className="ok" role="status" style={{ marginBottom: 16 }}>
          ✓ Your email is confirmed. You can now post, comment, vote, join challenges and share playlists.
        </div>
        <Link className="btn btn-p wide" href={user ? '/community' : '/login'}>
          {user ? 'Go to the community' : 'Log in'}
        </Link>
      </AuthShell>
    );

  if (row)
    return (
      <AuthShell>
        <h2>Confirm your email</h2>
        <p className="authlead">
          Confirm <b>{row.email}</b> as the email for your account.
        </p>
        <ConfirmEmailForm token={String(token)} />
      </AuthShell>
    );

  return (
    <AuthShell>
      {user?.emailVerified ? (
        <>
          <h2>You’re all set</h2>
          <p className="authlead">Your email is already confirmed.</p>
          <Link className="btn btn-p wide" href="/">
            Go to the home page
          </Link>
        </>
      ) : (
        <>
          <h2>This link has expired</h2>
          <p className="authlead">
            Confirmation links work once, for 24 hours.{' '}
            {user ? 'Ask for a new one below and use the latest email.' : 'Log in to ask for a new one.'}
          </p>
          {user ? (
            <ResendVerification />
          ) : (
            <Link className="btn btn-p wide" href="/login?callbackUrl=%2Fverify-email">
              Log in
            </Link>
          )}
        </>
      )}
    </AuthShell>
  );
}
