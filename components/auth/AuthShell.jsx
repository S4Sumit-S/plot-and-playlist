import Link from 'next/link';
import Icon from '@/components/Icon';

const FEATURES = [
  ['book', 'Get Personalised Recommendations'],
  ['play', 'Create Watch & Read Playlists'],
  ['users', 'Join Story Communities & Discussions'],
  ['award', 'Track Your Reading & Watching Journey'],
];
const WHY = [
  'Save your favourite books, movies and series',
  'Create and share your own playlists',
  'Get recommendations based on your taste',
  'Join discussions, clubs and story challenges',
  'Track your reading and watching journey',
];

/** The welcome layout shared by sign-up, log-in and password pages: story scene on the left, form card on the right. */
export default function AuthShell({ children, why = false }) {
  return (
    <section className="welcome">
      <div className="scene" />
      <div className="in">
        <div>
          <h1>
            Welcome to
            <br />
            The Plot &amp; <span className="uline">Playlist</span>
          </h1>
          <div className="tag">Where stories find their people</div>
          <p style={{ fontSize: 18, maxWidth: 640, opacity: 0.92 }}>
            Discover books, movies and series, create your own playlists, and connect with a community that
            loves stories as much as you do.
          </p>
          <div className="feat4">
            {FEATURES.map(([i, t]) => (
              <div key={t}>
                <Icon name={i} />
                {t}
              </div>
            ))}
          </div>
        </div>
        <div className="signup">
          <div className="skip">
            <Link className="link" href="/">
              Skip for now <Icon name="arrowR" />
            </Link>
          </div>
          {children}
          {why && (
            <>
              <div className="why">Why sign up?</div>
              <ul className="checks">
                {WHY.map((t) => (
                  <li key={t}>
                    <Icon name="check" />
                    {t}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
