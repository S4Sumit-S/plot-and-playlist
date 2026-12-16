'use client';
import { useFormStatus } from 'react-dom';

/** Submit button that shows a busy label while the server is working. */
export default function SubmitButton({
  children,
  busy = 'Working…',
  className = 'btn btn-p',
  disabled,
  ...rest
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending} {...rest}>
      {pending ? busy : children}
    </button>
  );
}
