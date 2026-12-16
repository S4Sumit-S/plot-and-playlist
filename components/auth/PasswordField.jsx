'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';
import { passwordStrength, PASSWORD_MIN } from '@/lib/password-rules';

const LEVELS = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'];

/** Password box with a show/hide button and, optionally, a strength meter. */
export default function PasswordField({
  name = 'password',
  label = 'Password',
  autoComplete = 'current-password',
  meter = false,
  error,
  hint,
  id,
}) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState('');
  const [edited, setEdited] = useState(false);
  const shownError = edited ? null : error;
  const score = value.length < PASSWORD_MIN ? 0 : Math.max(1, passwordStrength(value));
  const fieldId = id || `f-${name}`;
  return (
    <div className="afield">
      <label htmlFor={fieldId}>{label}</label>
      <div className="pwbox">
        <input
          id={fieldId}
          className="field"
          type={show ? 'text' : 'password'}
          name={name}
          autoComplete={autoComplete}
          required
          maxLength={128}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setEdited(true);
          }}
          aria-invalid={shownError ? 'true' : undefined}
          aria-describedby={shownError ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        />
        <button
          type="button"
          className="pweye"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          <Icon name={show ? 'eyeoff' : 'eye'} />
        </button>
      </div>
      {meter && value && (
        <div className={`pwmeter s${score}`} aria-live="polite">
          <span>
            <i />
            <i />
            <i />
            <i />
          </span>
          {LEVELS[score]}
        </div>
      )}
      {hint && !shownError && (
        <small id={`${fieldId}-hint`} className="ahint">
          {hint}
        </small>
      )}
      {shownError && (
        <span id={`${fieldId}-err`} className="ferr">
          {shownError}
        </span>
      )}
    </div>
  );
}
