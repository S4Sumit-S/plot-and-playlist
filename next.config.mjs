const dev = process.env.NODE_ENV !== 'production';

// Pages get their Content Security Policy from proxy.js (with a fresh nonce on every request).
// Everything else (API answers, images, built files) gets this strict one: it never needs to run scripts.
const fallbackCsp =
  "default-src 'none'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // Browsers remember to use https only (ignored on http://localhost).
  ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  // Profile photos can be up to 5 MB (they are shrunk to 256×256 before saving)
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/api/:path*', headers: [{ key: 'Content-Security-Policy', value: fallbackCsp }] },
      { source: '/img/:path*', headers: [{ key: 'Content-Security-Policy', value: fallbackCsp }] },
    ];
  },
};
export default nextConfig;
