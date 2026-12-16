import CookieSettingsButton from '@/components/analytics/CookieSettingsButton';
import { GA_ID } from '@/lib/analytics';

export const metadata = { title: 'Cookies & analytics' };

export default function CookiesPage() {
  return (
    <div className="wrap cookiespage">
      <h1 className="h2" style={{ fontSize: 34 }}>
        Cookies &amp; analytics
      </h1>
      <p>
        We use Google Analytics 4 to learn which pages and features people use, so we know what to improve.
        It’s on by default, and a notice tells you so on your first visit. You can turn it off with one click,
        and then nothing more is sent.
      </p>
      {GA_ID && (
        <p>
          Change it any time: <CookieSettingsButton />. Turning it off also removes the Google Analytics
          cookies from your browser.
        </p>
      )}
      <p>
        If your browser sends the <i>Global Privacy Control</i> signal, analytics is off for you
        automatically.
      </p>

      <h2 className="h2">What is never sent</h2>
      <p>
        Your name, email, username, password, profile, or anything you write (posts, comments, reviews,
        playlist names). Profile, playlist and post addresses are sent without the name or number in them, and
        we don’t send what you type into search unless it matched books, movies or series on the site (and
        never if it looks like an email, a phone number or a web address). We don’t link visits to your
        account, and Google’s advertising features are switched off.
      </p>

      <h2 className="h2">What is counted</h2>
      <ul>
        <li>Pages visited, roughly how long, and the kind of device and browser</li>
        <li>
          Roughly where visitors are (country or city, worked out by Google; IP addresses aren’t stored)
        </li>
        <li>Which site sent you here (for example Instagram or a search engine)</li>
        <li>
          Things done on the site: signing up, confirming your email, taking the Story Vibe quiz, opening a
          title, clicking a recommendation or a “Where to watch” link, adding a favourite, creating, liking or
          sharing a playlist, posting, liking or commenting, rating or reviewing (the star rating only),
          searching, choosing a genre, and joining a challenge
        </li>
      </ul>

      <h2 className="h2">Cookies and storage we use</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>What it’s for</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Sign-in cookies</td>
            <td>Keep you logged in. Needed for the site to work.</td>
            <td>Until you log out (30 days at most)</td>
          </tr>
          <tr>
            <td>
              <code>analytics-consent</code> (in your browser)
            </td>
            <td>Remembers whether you turned analytics off (or on again).</td>
            <td>Until you clear it</td>
          </tr>
          <tr>
            <td>
              <code>storyVibeAnswers</code> (in your browser)
            </td>
            <td>Keeps your quiz answers so you don’t lose them if you sign up halfway.</td>
            <td>Until you clear it</td>
          </tr>
          <tr>
            <td>
              <code>pp_ev</code>
            </td>
            <td>
              For a moment after signing up or creating a playlist, holds just the name of that action so it
              can be counted on the next page (unless you turned analytics off). Holds nothing about you.
            </td>
            <td>2 minutes</td>
          </tr>
          <tr>
            <td>
              <code>_ga</code>, <code>_ga_…</code> (Google Analytics, unless you turn it off)
            </td>
            <td>A random number that tells Google your visits come from the same browser.</td>
            <td>About 13 months</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small" style={{ marginTop: 18 }}>
        Google processes this data under its own privacy policy:{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
          policies.google.com/privacy
        </a>
        .
      </p>
    </div>
  );
}
