'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { resetPasswordAction } from '@/app/actions/auth';
import PasswordField from './PasswordField';

export default function ResetForm({ token }) {
  const [state, action, pending] = useActionState(resetPasswordAction, { errors: {} });
  const e = state?.errors || {};
  return (
    <form action={action} className="authform" key={state?.n}>
      <input type="hidden" name="token" value={token} />
      {e.form && (
        <div className="err" role="alert">
          {e.form} <Link href="/forgot-password">Get a new link</Link>
        </div>
      )}
      <PasswordField
        name="password"
        label="New password"
        autoComplete="new-password"
        meter
        error={e.password}
        hint="At least 8 characters."
      />
      <button className="btn btn-p wide" disabled={pending}>
        {pending ? 'Saving…' : 'Save new password and log in'}
      </button>
    </form>
  );
}
