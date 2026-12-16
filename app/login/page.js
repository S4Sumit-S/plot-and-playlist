import { redirect } from 'next/navigation';
import AuthShell from '@/components/auth/AuthShell';
import LoginForm from '@/components/auth/LoginForm';
import DevLogin from '@/components/auth/DevLogin';
import { devLoginEnabled } from '@/auth';
import { getCurrentUser } from '@/lib/session';
import { safePath as safe } from '@/lib/request';

export const metadata = { title: 'Log in' };

const ERRORS = {
  dev: 'Developer login failed. Check the email address.',
  AccessDenied: 'This account can’t log in. Contact support if you think this is a mistake.',
  Configuration: 'Log-in isn’t set up correctly. Check AUTH_SECRET in your .env file.',
  CredentialsSignin: 'That email and password don’t match an account.',
};

export default async function LoginPage({ searchParams }) {
  const sp = await searchParams;
  const callbackUrl = safe(sp.callbackUrl);
  if (await getCurrentUser()) redirect(callbackUrl);
  const initialError = sp.error
    ? ERRORS[sp.error] || 'Something went wrong logging you in. Please try again.'
    : null;
  return (
    <AuthShell>
      <h2>Welcome back</h2>
      <p className="authlead">
        {sp.reset
          ? 'Your password has been changed. Log in with your new password.'
          : 'Log in to your shelves, playlists and recommendations.'}
      </p>
      <LoginForm callbackUrl={callbackUrl} initialError={initialError} />
      {devLoginEnabled && <DevLogin callbackUrl={callbackUrl} />}
    </AuthShell>
  );
}
