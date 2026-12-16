import Link from 'next/link';
import Icon from './Icon';

/** Shown where recommendations would be, before we know anything about your taste. */
export default function ForYouPrompt({ signedIn }) {
  return (
    <div className="fyprompt panel">
      <span className="fyprompt-ic">
        <Icon name="sparkle" />
      </span>
      <div>
        <b>{signedIn ? 'Tell us your Story Vibe' : 'Get recommendations made for you'}</b>
        <p className="muted">
          {signedIn
            ? 'Answer six quick questions, or rate and shelve a few titles, and we’ll start picking stories for you.'
            : 'Take the one-minute Story Vibe quiz. Create a free account to keep your picks.'}
        </p>
      </div>
      <Link className="btn btn-p" href="/quiz">
        Take the quiz <Icon name="arrowR" />
      </Link>
    </div>
  );
}
