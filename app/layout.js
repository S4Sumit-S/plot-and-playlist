import './globals.css';
import Header from '@/components/Header';
import VerifyBanner from '@/components/auth/VerifyBanner';
import Footer from '@/components/Footer';
import NavProgress from '@/components/NavProgress';
import Analytics from '@/components/analytics/Analytics';
import { Suspense } from 'react';
import { THEME_SCRIPT } from '@/lib/theme';
import { headers } from 'next/headers';
import { GA_ID, gaHeadScript } from '@/lib/analytics';

export const metadata = {
  title: { default: 'The Plot & Playlist', template: '%s · The Plot & Playlist' },
  description:
    'Discover books, movies and series, build playlists for every mood, and talk stories with people who love them as much as you do.',
  icons: { icon: '/img/logo.png' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#fdf5f3', // switched to the dark colour by the theme switch
};

export default async function RootLayout({ children }) {
  // The per-request nonce from proxy.js: only scripts carrying it are allowed to run.
  const nonce = (await headers()).get('x-nonce') || undefined;
  return (
    // The theme script sets data-theme before React loads, so React mustn't complain about it.
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Picks light or dark before the first paint (no flash). See lib/theme.js. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Google tag (gtag.js) for Google Analytics 4, on every page. Setup first, then Google's script.
            Both carry this request's nonce, so the security policy lets them run. */}
        {GA_ID && (
          <>
            <script nonce={nonce} dangerouslySetInnerHTML={{ __html: gaHeadScript(GA_ID) }} />
            <script nonce={nonce} async src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} />
          </>
        )}
        {/* Fonts are served from /public/fonts (no trip to Google). The two used on every page load first. */}
        <link
          rel="preload"
          href="/fonts/dm-sans-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin=""
        />
        <link
          rel="preload"
          href="/fonts/dm-serif-display-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin=""
        />
      </head>
      <body>
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <Header />
        <VerifyBanner />
        <main>{children}</main>
        <Footer />
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
