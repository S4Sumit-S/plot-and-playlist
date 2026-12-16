'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AuthError } from 'next-auth';
import { signIn, signOut } from '@/auth';
import { queueEvent } from '@/lib/analytics-server';
import { createAccount, requestPasswordReset, resetPassword } from '@/services/accounts';
import { minutes } from '@/services/rate-limit';
import { ipFrom, safePath } from '@/lib/request';
import { getCurrentUser } from '@/lib/session';
import { confirmEmail, sendVerification } from '@/services/email-verification';

async function clientIp() {
  const h = await headers();
  return ipFrom((name) => h.get(name));
}

/** Turns an Auth.js log-in error into a message for the form. */
function loginMessage(e) {
  const [code, wait] = String(e?.code || '').split(':');
  if (code === 'locked')
    return `Too many attempts. For your security, wait ${minutes(Number(wait) || 900)} minutes and try again, or reset your password.`;
  if (code === 'banned')
    return 'This account has been suspended. Contact support if you think this is a mistake.';
  return 'That email and password don’t match an account. Check them and try again.';
}

export async function signOutAction() {
  await signOut({ redirectTo: '/' });
}

/** Sign-up form (useActionState). New members go to the Story Vibe quiz unless they came from elsewhere. */
export async function signUpAction(_prev, formData) {
  const values = {
    name: String(formData.get('name') || ''),
    email: String(formData.get('email') || ''),
    username: String(formData.get('username') || ''),
  };
  const password = String(formData.get('password') || '');
  const callbackUrl = safePath(formData.get('callbackUrl') || '');
  const result = await createAccount({ ...values, password }, { ip: await clientIp() });
  if (result.errors) return { errors: result.errors, values, n: Date.now() };
  await queueEvent('sign_up');
  await signIn('password', {
    email: result.user.email,
    password,
    redirectTo: callbackUrl === '/' ? '/quiz?welcome=1' : callbackUrl,
  });
}

/** Log-in form (useActionState). */
export async function logInAction(_prev, formData) {
  const email = String(formData.get('email') || '').trim();
  try {
    await signIn('password', {
      email,
      password: String(formData.get('password') || ''),
      redirectTo: safePath(formData.get('callbackUrl')),
    });
  } catch (e) {
    if (e instanceof AuthError) return { error: loginMessage(e), email, n: Date.now() };
    throw e; // Next.js uses an error to perform the redirect after a successful log-in
  }
}

/** "Forgot password" form. Always answers the same way, whether or not the email has an account. */
export async function forgotPasswordAction(_prev, formData) {
  const email = String(formData.get('email') || '').trim();
  const result = await requestPasswordReset(email, { ip: await clientIp() });
  if (result.error) return { error: result.error, email, n: Date.now() };
  return { sent: true, email, devLink: result.devLink };
}

/** New password from a reset link; signs you straight in afterwards. */
export async function resetPasswordAction(_prev, formData) {
  const token = String(formData.get('token') || '');
  const password = String(formData.get('password') || '');
  const result = await resetPassword(token, password);
  if (result.errors) return { errors: result.errors, n: Date.now() };
  await signIn('password', { email: result.email, password, redirectTo: '/?reset=1' });
}

// Development-only quick login (AUTH_DEV_LOGIN=true). Never active in production.
export async function devSignIn(formData) {
  try {
    const name = String(formData.get('name') || '').trim();
    await signIn('dev', {
      email: formData.get('email'),
      // Only send a name when one was typed (Auth.js would otherwise send the text "undefined")
      ...(name ? { name } : {}),
      redirectTo: safePath(formData.get('callbackUrl')),
    });
  } catch (e) {
    if (e instanceof AuthError) redirect('/login?error=dev');
    throw e;
  }
}

/** "Resend email": sends a new confirmation link to the signed-in account. */
export async function resendVerificationAction() {
  const user = await getCurrentUser();
  if (!user) return { error: 'Please log in first.' };
  if (user.emailVerified) return { ok: true, already: true };
  return sendVerification(user.id);
}

/** The button on the confirmation page (a click, so email scanners opening links can't use them up). */
export async function confirmEmailAction(_prev, formData) {
  const token = String(formData.get('token') || '');
  const result = await confirmEmail(token);
  if (result.error) return { error: result.error };
  // A fresh page (without the used-up code in the address), and the banner disappears.
  redirect('/verify-email?confirmed=1');
}
