'use client';
import { useState, useTransition } from 'react';
import { resendVerificationAction } from '@/app/actions/auth';
import { track } from '@/lib/analytics';

/** "Resend email" button. `compact` is the small version used in the banner. */
export default function ResendVerification({ compact = false }) {
  const [state, setState] = useState(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const r = await resendVerificationAction();
      setState(r?.error ? { error: r.error } : { ok: true, devLink: r?.devLink });
      if (!r?.error && !r?.already) track('verification_resend');
    });
  return (
    <span className={compact ? 'resendv compact' : 'resendv'}>
      <button
        type="button"
        className={compact ? 'linkbtn' : 'btn btn-p wide'}
        onClick={send}
        disabled={pending}
      >
        {pending ? 'Sending…' : 'Resend email'}
      </button>
      <span role="status" aria-live="polite">
        {state?.ok && <span className="resendv-msg">Sent! Check your inbox (and spam folder).</span>}
        {state?.error && <span className="resendv-msg resendv-err">{state.error}</span>}
      </span>
      {state?.devLink && (
        <span className="devnote">
          <b>Development only:</b> no email service is set up, so here is the link:
          <a href={state.devLink}>Open confirmation link</a>
        </span>
      )}
    </span>
  );
}
