import Link from 'next/link';
import Icon from '@/components/Icon';
import AdminNav from '@/components/admin/AdminNav';
import EventForm from '@/components/admin/EventForm';
import EventAdminActions from '@/components/events/HostControls';
import LocalTime from '@/components/LocalTime';
import { StatusChip } from '@/components/events/EventRow';
import { requireStaff } from '@/lib/session';
import { allEvents, getEvent, EVENT_KINDS } from '@/services/events';
import { listClubs, openReportCount } from '@/services/community';

export const metadata = { title: 'Events · Admin' };
export const dynamic = 'force-dynamic';

const plain = (e) =>
  e && {
    id: e.id,
    name: e.name,
    subtitle: e.subtitle,
    description: e.description,
    kind: e.kind,
    startsAt: new Date(e.startsAt).toISOString(),
    endsAt: e.endsAt ? new Date(e.endsAt).toISOString() : null,
    club: e.club ? { id: e.club.id } : null,
    title: e.title ? { id: e.title.id, title: e.title.title, type: e.title.type } : null,
    stages: e.stages.map((s) => ({ id: s.id, label: s.label, opensAt: new Date(s.opensAt).toISOString() })),
  };

export default async function AdminEventsPage({ searchParams }) {
  const me = await requireStaff('/admin/events');
  const sp = await searchParams;
  const editing = typeof sp.edit === 'string' ? await getEvent(sp.edit, me) : null;
  const creating = sp.new === '1';
  const [events, clubs, open] = await Promise.all([allEvents(), listClubs(me), openReportCount()]);
  return (
    <div className="wrap admin">
      <AdminNav active="/admin/events" role={me.role} openReports={open} />
      <div className="sec-head">
        <h1 className="h2" style={{ fontSize: 38 }}>
          Events
        </h1>
        {!creating && !editing && (
          <Link className="btn btn-p" href="/admin/events?new=1">
            <Icon name="plus" /> New event
          </Link>
        )}
      </div>
      <p className="muted">
        Watch-alongs, read-alongs, book clubs and release days. Members RSVP, get a reminder when it starts,
        and talk on the event page while it’s on.
      </p>
      {(creating || editing) && (
        <EventForm event={plain(editing)} clubs={clubs.map((c) => ({ id: c.id, name: c.name }))} />
      )}
      <div className="panel box">
        {events.length === 0 ? (
          <p className="muted">No events yet.</p>
        ) : (
          <table className="atable">
            <thead>
              <tr>
                <th>When</th>
                <th>Event</th>
                <th>Going</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <LocalTime iso={new Date(e.startsAt).toISOString()} format="datetime" />
                  </td>
                  <td>
                    <Link href={`/community/events/${e.id}`}>
                      <b>{e.name}</b>
                    </Link>{' '}
                    <StatusChip status={e.status} />
                    {e.discussionLocked && <span className="evchip">Chat closed</span>}
                    <br />
                    <small className="muted">
                      {EVENT_KINDS[e.kind]?.label}
                      {e.title ? ` · ${e.title.title}` : ''}
                    </small>
                  </td>
                  <td>{e.going}</td>
                  <td>
                    <EventAdminActions
                      compact
                      event={{ id: e.id, status: e.status, discussionLocked: e.discussionLocked }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
