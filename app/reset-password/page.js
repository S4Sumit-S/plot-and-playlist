import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import ResetForm from '@/components/auth/ResetForm';
import { findResetToken } from '@/services/accounts';

// The link's code must never be passed on to other sites.
export const metadata = { title: 'Choose a new password', robots: { index: false }, referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage({ searchParams }) {
  const { token } = await searchParams;
  const row = await findResetToken(token);
  return (
    <AuthShell>
      {row ? (
        <>
          <h2>Choose a new password</h2>
          <p className="authlead">
            For <b>{row.email}</b>. Your other devices will be signed out.
          </p>
          <ResetForm token={token} />
        </>
      ) : (
        <>
          <h2>This link has expired</h2>
          <p className="authlead">
            Reset links work once, for one hour. Ask for a new one and use the latest email.
          </p>
          <Link className="btn btn-p wide" href="/forgot-password">
            Send me a new link
          </Link>
        </>
      )}
    </AuthShell>
  );
}
