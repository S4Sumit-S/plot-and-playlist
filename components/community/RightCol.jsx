import Link from 'next/link';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';
import ChallengeCard from '@/components/challenges/ChallengeCard';
import EventRow from '@/components/events/EventRow';

/** Right column: people to follow, popular posts, challenges and upcoming events. */
export default function RightCol({ people = [], popular = [], challenges = [], events = [], signedIn }) {
  return (
    <div className="rcol cright">
      {people.length > 0 && (
        <section className="panel box" aria-labelledby="wtf-h">
          <h2 id="wtf-h" className="h2">
            Who to Follow
          </h2>
          {people.map((u) => (
            <div key={u.id} className="club person">
              <Link href={`/u/${u.username}`} className="pwho">
                <Avatar name={u.name} image={u.image} username={u.username} />
                <span>
                  <b className="pname">{u.name || u.username}</b>
                  <small>
                    {u.posts} post{u.posts === 1 ? '' : 's'} lately
                  </small>
                </span>
              </Link>
              <FollowButton userId={u.id} username={u.username} following={false} signedIn={signedIn} small />
            </div>
          ))}
        </section>
      )}
      {popular.length > 0 && (
        <section className="panel box" aria-labelledby="pop-h">
          <h2 id="pop-h" className="h2">
            Popular This Week
          </h2>
          <ol className="poplist">
            {popular.map((p) => (
              <li key={p.id}>
                <Link href={`/community/p/${p.id}`}>
                  <b>{p.heading}</b>
                  <small>
                    <Icon name="heart" /> {p.likes} · <Icon name="msg" /> {p.comments}
                    {p.club ? ` · ${p.club.name}` : ''}
                  </small>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
      {challenges.length > 0 && (
        <section className="panel box" aria-labelledby="ch-h">
          <div className="rc-head">
            <h2 id="ch-h" className="h2">
              {challenges.some((c) => c.joined) ? 'Your Challenges' : 'Ongoing Challenges'}
            </h2>
            <Link className="link" href="/community/challenges">
              View All <Icon name="arrowR" />
            </Link>
          </div>
          {challenges.map((c) => (
            <ChallengeCard key={c.id} c={c} compact />
          ))}
        </section>
      )}
      <section className="panel box" aria-labelledby="ev-h">
        <div className="rc-head">
          <h2 id="ev-h" className="h2">
            Upcoming Events
          </h2>
          <Link className="link" href="/community/events">
            View All <Icon name="arrowR" />
          </Link>
        </div>
        {events.length ? (
          events.map((e) => <EventRow key={e.id} e={e} compact />)
        ) : (
          <p className="muted small">Nothing scheduled yet. Watch-alongs and book clubs will show up here.</p>
        )}
      </section>
    </div>
  );
}
