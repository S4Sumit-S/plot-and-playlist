import { redirect } from 'next/navigation';
import AuthShell from '@/components/auth/AuthShell';
import SignupForm from '@/components/auth/SignupForm';
import { getCurrentUser } from '@/lib/session';
import { safePath as safe } from '@/lib/request';

export const metadata = { title: 'Create your account' };

export default async function SignupPage({ searchParams }) {
  const sp = await searchParams;
  const callbackUrl = safe(sp.callbackUrl);
  if (await getCurrentUser()) redirect(callbackUrl);
  return (
    <AuthShell why>
      <h2>Create your account</h2>
      <p className="authlead">
        Free, and takes under a minute. Then tell us your Story Vibe and we’ll find stories you’ll love.
      </p>
      <SignupForm callbackUrl={callbackUrl} />
    </AuthShell>
  );
}
