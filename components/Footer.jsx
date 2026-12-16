import Link from 'next/link';
import CookieSettingsButton from './analytics/CookieSettingsButton';
import { GA_ID } from '@/lib/analytics';

export default function Footer() {
  const tmdb = Boolean(process.env.TMDB_API_KEY);
  return (
    <footer>
      <b>The Plot &amp; Playlist</b>
      Where stories find their people · Books, movies &amp; series, all in one cosy corner.
      <div className="credits">
        Book covers courtesy of{' '}
        <a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">
          Open Library
        </a>
        . TV information and images from{' '}
        <a href="https://www.tvmaze.com" target="_blank" rel="noopener noreferrer">
          TVmaze
        </a>{' '}
        (CC BY-SA). Movie data and IMDb ratings via{' '}
        <a href="https://www.omdbapi.com" target="_blank" rel="noopener noreferrer">
          OMDb
        </a>
        .
        {tmdb && (
          <>
            {' '}
            This product uses the TMDB API but is not endorsed or certified by{' '}
            <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">
              TMDB
            </a>
            .
          </>
        )}
      </div>
      <div className="footlinks">
        <Link href="/cookies">Cookies &amp; analytics</Link>
        {GA_ID && <CookieSettingsButton />}
      </div>
    </footer>
  );
}
