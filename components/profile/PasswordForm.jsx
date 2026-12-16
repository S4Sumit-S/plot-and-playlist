'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { changePasswordAction } from '@/app/u/actions';
import PasswordField from '@/components/auth/PasswordField';

export default function PasswordForm({ hasPassword }) {
  const [state, action, pending] = useActionState(changePasswordAction, { errors: {} });
  const e = state?.errors || {};
  return (
    <form action={action} className="pform" key={state?.n}>
      {state?.ok && (
        <p className="ok" role="status">
          ✓ Password saved. You’re still signed in here; other devices have been signed out.
        </p>
      )}
      {e.form && <p className="err">{e.form}</p>}
      {hasPassword ? (
        <PasswordField
          name="current"
          label="Current password"
          autoComplete="current-password"
          error={e.current}
          id="pw-current"
        />
      ) : (
        <p className="muted small">
          Your account doesn’t have a password yet (it was made with the developer login). Set one so you can
          log in with your email.
        </p>
      )}
      <PasswordField
        name="next"
        label={hasPassword ? 'New password' : 'Password'}
        autoComplete="new-password"
        meter
        error={e.next}
        hint="At least 8 characters."
        id="pw-next"
      />
      <button className="btn btn-p" disabled={pending}>
        {pending ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}
      </button>
      {hasPassword && (
        <small className="muted">
          Forgot it? <Link href="/forgot-password">Reset it by email</Link>.
        </small>
      )}
    </form>
  );
}
