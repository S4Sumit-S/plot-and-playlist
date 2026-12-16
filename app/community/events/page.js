import Link from 'next/link';
import Icon from '@/components/Icon';
import { getCurrentUser, isStaff } from '@/lib/session';
import CommunityGate from '@/components/community/Gate';
import CommunityHero from '@/components/community/Hero';
import EventRow from '@/components/events/EventRow';
import { listEvents } from '@/services/events';

export const metadata = { title: 'Events · Community' };
export const dynamic = 'force-dynamic';

export default async function EventsPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) return <CommunityGate callbackUrl="/community/events" title="Log in to see events" />;
  const sp = await searchParams;
  const past = sp.when === 'past';
  const viewer = { id: user.id, role: user.role };
  const events = await listEvents({ viewer, when: past ? 'past' : 'upcoming', limit: 60 });
  const live = past ? [] : events.filter((e) => e.status === 'live');
  const later = past ? events : events.filter((e) => e.status !== 'live');
  return (
    <>
      <CommunityHero
        title="Events"
        sub="Watch-alongs, read-alongs and book clubs. Read or watch wherever you like, then meet here at the same time to talk about it."
        compact
      />
      <div className="wrap evpage">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/community">
            <Icon name="arrowL" /> Community
          </Link>
          {isStaff(user) && (
            <Link className="linkbtn staff-link" href="/admin/events">
              <Icon name="plus" /> Create an event
            </Link>
          )}
        </nav>
        <div className="tabs" role="tablist" aria-label="Which events">
          <Link
            className={`pill ${past ? '' : 'on'}`}
            href="/community/events"
            aria-current={past ? undefined : 'page'}
          >
            Upcoming
          </Link>
          <Link
            className={`pill ${past ? 'on' : ''}`}
            href="/community/events?when=past"
            aria-current={past ? 'page' : undefined}
          >
            Past
          </Link>
        </div>
        {live.length > 0 && (
          <section className="panel box" aria-labelledby="live-h">
            <h2 id="live-h" className="h2">
              <span className="livechip">
                <i /> Happening now
              </span>
            </h2>
            {live.map((e) => (
              <EventRow key={e.id} e={e} />
            ))}
          </section>
        )}
        <section className="panel box" aria-labelledby="ev-h">
          <h2 id="ev-h" className="h2">
            {past ? 'Past events' : 'Coming up'}
          </h2>
          {later.length === 0 ? (
            <p className="muted empty">
              {past ? 'No past events yet.' : 'Nothing scheduled right now. Check back soon!'}
            </p>
          ) : (
            later.map((e) => <EventRow key={e.id} e={e} rsvp={!past} />)
          )}
        </section>
        <p className="muted small honour">
          <Icon name="bell" /> Tap “I’m going” and we’ll send you a reminder notification when it’s about to
          start.
        </p>
      </div>
    </>
  );
}
