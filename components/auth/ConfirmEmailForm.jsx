'use client';
import { useActionState } from 'react';
import { confirmEmailAction } from '@/app/actions/auth';

/** One click to confirm (a button, so automatic link scanners in some inboxes can't use the link up). */
export default function ConfirmEmailForm({ token }) {
  const [state, action, pending] = useActionState(confirmEmailAction, {});
  return (
    <form action={action} className="authform">
      {state?.error && (
        <div className="err" role="alert">
          {state.error}
        </div>
      )}
      <input type="hidden" name="token" value={token} />
      <button className="btn btn-p wide" disabled={pending}>
        {pending ? 'Confirming…' : 'Confirm my email'}
      </button>
    </form>
  );
}
