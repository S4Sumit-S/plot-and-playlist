'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { logInAction } from '@/app/actions/auth';
import PasswordField from './PasswordField';

export default function LoginForm({ callbackUrl, initialError }) {
  const [state, action, pending] = useActionState(logInAction, { error: initialError, email: '', n: 0 });
  const signupHref = `/signup${callbackUrl !== '/' ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ''}`;
  return (
    <form action={action} className="authform" key={state?.n}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {state?.error && (
        <div className="err" role="alert">
          {state.error}
        </div>
      )}
      <div className="afield">
        <label htmlFor="f-email">Email</label>
        <input
          id="f-email"
          className="field"
          type="email"
          name="email"
          autoComplete="email"
          required
          defaultValue={state?.email}
          placeholder="you@example.com"
        />
      </div>
      <PasswordField name="password" autoComplete="current-password" />
      <div className="authrow">
        <Link href="/forgot-password" className="link">
          Forgot password?
        </Link>
      </div>
      <button className="btn btn-p wide" disabled={pending}>
        {pending ? 'Logging in…' : 'Log in'}
      </button>
      <p className="authswitch">
        New here? <Link href={signupHref}>Create an account</Link>
      </p>
    </form>
  );
}
