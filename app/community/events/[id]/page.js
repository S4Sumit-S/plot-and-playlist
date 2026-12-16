import { cache } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import Cover from '@/components/Cover';
import LocalTime from '@/components/LocalTime';
import LiveRefresh from '@/components/LiveRefresh';
import { getCurrentUser, isStaff } from '@/lib/session';
import CommunityGate from '@/components/community/Gate';
import Comments from '@/components/community/Comments';
import ClubThumb from '@/components/community/ClubThumb';
import RsvpButton from '@/components/events/RsvpButton';
import { EventDate, StatusChip } from '@/components/events/EventRow';
import WhereTo from '@/components/title/WhereTo';
import HostControls, { OpenStageButton } from '@/components/events/HostControls';
import { getEvent, EVENT_KINDS, endOf } from '@/services/events';
import { listComments } from '@/services/community';

export const dynamic = 'force-dynamic';

const load = cache(async (id) => {
  const user = await getCurrentUser();
  if (!user) return { user: null };
  const viewer = { id: user.id, role: user.role };
  return { user, viewer, event: await getEvent(id, viewer) };
});

export async function generateMetadata({ params }) {
  const { event } = await load((await params).id);
  return { title: event ? `${event.name} · Events` : 'Events', robots: { index: false } };
}

export default async function EventPage({ params, searchParams }) {
  const { id } = await params;
  const { user, viewer, event: e } = await load(id);
  if (!user)
    return <CommunityGate callbackUrl={`/community/events/${id}`} title="Log in to see this event" />;
  if (!e) notFound();
  const sp = await searchParams;
  const kind = EVENT_KINDS[e.kind] || EVENT_KINDS.discussion;
  const start = new Date(e.startsAt).toISOString();
  const end = endOf(e).toISOString();
  const live = e.status === 'live';
  const staff = isStaff(user);
  // Who can post: nobody on a cancelled event; only hosts once the chat is closed.
  const poster = e.status === 'cancelled' || (e.discussionLocked && !staff) ? null : viewer;
  const hostEvent = {
    id: e.id,
    status: e.status,
    discussionLocked: e.discussionLocked,
  };
  const open = e.status === 'upcoming' || live;
  const country = (await headers()).get('x-vercel-ip-country') || '';

  const [main, ...stageComments] = await Promise.all([
    e.threadId ? listComments(e.threadId, viewer) : [],
    ...e.stages.map((s) => ((s.open || isStaff(user)) && s.threadId ? listComments(s.threadId, viewer) : [])),
  ]);
  const openStage = typeof sp.stage === 'string' ? sp.stage : null;

  return (
    <div className="wrap evdetail">
      <LiveRefresh active={live} seconds={10} />
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/community/events">
          <Icon name="arrowL" /> Events
        </Link>
      </nav>
      {staff && <HostControls event={hostEvent} afterDelete="/community/events" />}

      <header className="panel evhead">
        <div className="ev">
          <EventDate iso={start} />
          <div className="evinfo">
            <div className="evmeta">
              <StatusChip status={e.status} />
              <span>
                <Icon name={kind.icon} /> {kind.label}
              </span>
              {e.club && (
                <Link href={`/community/c/${e.club.slug}`}>
                  <Icon name="users" /> {e.club.name}
                </Link>
              )}
            </div>
            <h1>{e.name}</h1>
            {e.subtitle && <p className="evsub">{e.subtitle}</p>}
            <p className="evwhen">
              <Icon name="clock" /> <LocalTime iso={start} format="datetime" zone /> –{' '}
              <LocalTime iso={end} format={e.kind === 'book-club' ? 'datetime' : 'time'} />
            </p>
          </div>
          {open && <RsvpButton eventId={e.id} going={e.mine} count={e.going} />}
        </div>
        {e.description && <p className="evdesc">{e.description}</p>}
        <p className="muted small">{kind.verb}</p>
        {e.people.length > 0 && (
          <div className="going">
            <div className="faces">
              {e.people.map((p) => (
                <Link key={p.id} href={`/u/${p.username}`} title={p.name || p.username}>
                  <Avatar name={p.name} image={p.image} username={p.username} size={30} />
                </Link>
              ))}
            </div>
            <span className="muted small">
              {e.going} {e.status === 'ended' ? 'went' : 'going'}
            </span>
          </div>
        )}
      </header>

      <div className="postgrid">
        <div className="cmain">
          {e.status === 'cancelled' && (
            <p className="panel box err" role="status">
              This event was cancelled. The discussion is read-only.
            </p>
          )}
          {e.discussionLocked && e.status !== 'cancelled' && (
            <p className="panel box lockednote" role="status">
              <Icon name="lock" /> The host has closed this discussion.
              {staff ? ' (As a host, you can still post.)' : ''}
            </p>
          )}
          {e.title && (
            <p className="spoilnote">
              <Icon name="eyeoff" /> Event discussions can talk about anything in <b>{e.title.title}</b>.
              {e.stages.length > 0 && ' Book-club parts stay folded until you open them.'}
            </p>
          )}
          {e.threadId && (
            <Comments
              postId={e.threadId}
              comments={main}
              viewer={poster}
              id="thread"
              title={live ? 'Live discussion' : e.status === 'upcoming' ? 'Pre-show chat' : 'Discussion'}
              placeholder={live ? 'What do you think so far?' : 'Say hello, share plans, ask a question…'}
              emptyText={live ? 'Be the first to post!' : 'No messages yet.'}
            />
          )}
          {live && (
            <p className="muted small livenote">New messages appear automatically while the event is on.</p>
          )}

          {e.stages.length > 0 && (
            <section className="stages" aria-labelledby="stages-h">
              <h2 id="stages-h" className="h2">
                <Icon name="layers" /> Reading schedule
              </h2>
              {e.stages.map((s, i) => (
                <details key={s.id} className="panel stage" open={openStage === s.id} id={`stage-${s.id}`}>
                  <summary>
                    <span className="stnum">{i + 1}</span>
                    <span className="stlabel">
                      <b>{s.label}</b>
                      <small>
                        {s.open ? 'Open since ' : 'Opens '}
                        <LocalTime iso={new Date(s.opensAt).toISOString()} format="datetime" />
                      </small>
                    </span>
                    <span className="ststate">
                      {s.open ? (
                        <>
                          <Icon name="eyeoff" /> Spoilers up to here
                        </>
                      ) : (
                        <>
                          <Icon name="lock" /> Not open yet
                        </>
                      )}
                    </span>
                  </summary>
                  {!s.open && staff && (
                    <div className="stagehost">
                      <span className="muted small">Hosts can see inside before it opens.</span>
                      <OpenStageButton stageId={s.id} />
                    </div>
                  )}
                  {s.open || staff ? (
                    s.threadId && (
                      <Comments
                        postId={s.threadId}
                        comments={stageComments[i] || []}
                        viewer={poster}
                        id={`st-${s.id}`}
                        title={`Talk about ${s.label}`}
                        emptyText="Nobody has posted about this part yet."
                        bare
                      />
                    )
                  ) : (
                    <p className="muted">
                      This part’s discussion opens on its date, so nobody gets ahead of the group.
                    </p>
                  )}
                </details>
              ))}
            </section>
          )}
        </div>

        <aside className="rcol">
          {e.title && (
            <section className="panel box evtitle">
              <Link href={`/title/${e.title.slug}`} className="evtcard">
                <Cover title={e.title} small />
                <span>
                  <b>{e.title.title}</b>
                  <small>
                    {e.title.type} · {e.title.year}
                  </small>
                </span>
              </Link>
            </section>
          )}
          {e.title && <WhereTo title={e.title} country={country} />}
          {e.club && (
            <section className="panel box clubcard">
              <Link href={`/community/c/${e.club.slug}`} className="club">
                <ClubThumb club={e.club} />
                <span>
                  <b>{e.club.name}</b>
                  <small>Hosting this event</small>
                </span>
              </Link>
            </section>
          )}
          <section className="panel box">
            <h2 className="h2">How events work</h2>
            <ul className="rules">
              <li>Read or watch wherever you like: we don’t stream anything here.</li>
              <li>Tap “I’m going” to get a reminder when it starts.</li>
              <li>While it’s live, new messages appear without reloading.</li>
              <li>Be kind, and be careful with spoilers.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
