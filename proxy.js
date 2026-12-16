// Runs before every page: makes a fresh random "nonce" for this request and sends a Content Security
// Policy that only lets scripts carrying that nonce run. Next.js adds the nonce to its own scripts, and
// app/layout.js adds it to the theme script. Any script an attacker manages to inject into a page won't
// have it, so the browser refuses to run it (no more 'unsafe-inline' for scripts).
import { NextResponse } from 'next/server';

const dev = process.env.NODE_ENV !== 'production';
const ga = /^G-[A-Z0-9]{4,16}$/.test(process.env.NEXT_PUBLIC_GA_ID || '');

export function cspFor(nonce) {
  return [
    "default-src 'self'",
    // 'strict-dynamic': scripts loaded by our own (nonce-carrying) scripts may run too, e.g. Google
    // Analytics after "Accept". The listed hosts are only a fallback for very old browsers.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}${ga ? ' https://www.googletagmanager.com' : ''}`,
    // Inline styles are used for genre colours and covers. Style can't run code, so this stays allowed.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws: wss:' : ''}${ga ? ' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com https://appleid.apple.com",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function proxy(request) {
  const nonce = btoa(crypto.randomUUID());
  const csp = cspFor(nonce);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not API routes, built files, images or the favicon.
      source:
        '/((?!api|_next/static|_next/image|img|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
