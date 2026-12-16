'use client';
import { createPortal } from 'react-dom';

/**
 * A small message at the top of the screen, drawn on the page itself so no container can clip it.
 * Only shown after something happens in the browser, so it never renders on the server.
 */
export default function Toast({ children, kind = 'ok' }) {
  if (!children || typeof document === 'undefined') return null;
  return createPortal(
    <p className={`${kind} toast`} role={kind === 'err' ? 'alert' : 'status'}>
      {children}
    </p>,
    document.body,
  );
}
