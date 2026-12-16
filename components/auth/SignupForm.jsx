'use client';
import { useActionState, useRef } from 'react';
import Link from 'next/link';
import { signUpAction } from '@/app/actions/auth';
import PasswordField from './PasswordField';
import { track } from '@/lib/analytics';

export default function SignupForm({ callbackUrl }) {
  const [state, action, pending] = useActionState(signUpAction, { errors: {}, values: {}, n: 0 });
  const e = state?.errors || {};
  const v = state?.values || {};
  const started = useRef(false);
  const loginHref = `/login${callbackUrl !== '/' ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ''}`;
  return (
    <form
      action={action}
      className="authform"
      key={state?.n}
      noValidate={false}
      onInput={() => {
        if (started.current) return;
        started.current = true;
        track('sign_up_start');
      }}
    >
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {e.form && (
        <div className="err" role="alert">
          {e.form}
        </div>
      )}
      <div className="afield">
        <label htmlFor="f-name">Name</label>
        <input
          id="f-name"
          className="field"
          name="name"
          autoComplete="name"
          required
          maxLength={60}
          defaultValue={v.name}
          placeholder="What should we call you?"
          aria-invalid={e.name ? 'true' : undefined}
        />
        {e.name && <span className="ferr">{e.name}</span>}
      </div>
      <div className="afield">
        <label htmlFor="f-email">Email</label>
        <input
          id="f-email"
          className="field"
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={254}
          defaultValue={v.email}
          placeholder="you@example.com"
          aria-invalid={e.email ? 'true' : undefined}
        />
        {e.email && (
          <span className="ferr">
            {e.email} {/Log in/.test(e.email) && <Link href={loginHref}>Log in</Link>}
            {/Forgot password/.test(e.email) && <Link href="/forgot-password">Set a password</Link>}
          </span>
        )}
      </div>
      <div className="afield">
        <label htmlFor="f-username">
          Username <small>(optional)</small>
        </label>
        <span className="prefix">
          <i>/u/</i>
          <input
            id="f-username"
            name="username"
            maxLength={24}
            defaultValue={v.username}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="we’ll make one if you skip this"
            aria-invalid={e.username ? 'true' : undefined}
          />
        </span>
        {e.username && <span className="ferr">{e.username}</span>}
      </div>
      <PasswordField
        name="password"
        autoComplete="new-password"
        meter
        error={e.password}
        hint="At least 8 characters. A short phrase is easy to remember and hard to guess."
      />
      <button className="btn btn-p wide" disabled={pending}>
        {pending ? 'Creating your account…' : 'Create account'}
      </button>
      <p className="authswitch">
        Already have an account? <Link href={loginHref}>Log in</Link>
      </p>
    </form>
  );
}
