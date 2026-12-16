'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { forgotPasswordAction } from '@/app/actions/auth';

export default function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, {});
  if (state?.sent)
    return (
      <div className="authform">
        <div className="ok" role="status">
          If <b>{state.email}</b> has an account, we’ve sent it a link to choose a new password. The link
          works for one hour.
        </div>
        {state.devLink && (
          <div className="devnote">
            <b>Development only:</b> no email service is set up, so here is the link (it’s also printed in the
            terminal):
            <a href={state.devLink}>{state.devLink}</a>
          </div>
        )}
        <p className="authswitch">
          <Link href="/login">Back to log in</Link>
        </p>
      </div>
    );
  return (
    <form action={action} className="authform" key={state?.n}>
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
      <button className="btn btn-p wide" disabled={pending}>
        {pending ? 'Sending…' : 'Send me a reset link'}
      </button>
      <p className="authswitch">
        Remembered it? <Link href="/login">Log in</Link>
      </p>
    </form>
  );
}
