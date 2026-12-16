// Small helpers for reading requests safely.

/**
 * The visitor's IP address, for rate limits. Hosting platforms (Vercel, Netlify, Render…) put it in
 * x-real-ip, or append it as the last x-forwarded-for entry. Earlier entries can be typed by anyone, so
 * they are never trusted.
 */
export function ipFrom(getHeader) {
  const real = getHeader('x-real-ip')?.trim();
  if (real) return real;
  const forwarded = getHeader('x-forwarded-for');
  return forwarded?.split(',').at(-1).trim() || 'local';
}

/** Only a path on this site ("/books"), never another site ("//evil.com", "/\\evil.com", "https://…"). */
export function safePath(p) {
  return typeof p === 'string' &&
    p.startsWith('/') &&
    !p.startsWith('//') &&
    !/[\\\u0000-\u001f]/.test(p) &&
    p.length <= 500
    ? p
    : '/';
}

/** Makes text safe to use inside a LIKE/ILIKE pattern: % and _ match themselves, not "anything". */
export const likeEscape = (s) => String(s).replace(/[\\%_]/g, (c) => `\\${c}`);
