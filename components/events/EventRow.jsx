import Link from 'next/link';
import Icon from '@/components/Icon';
import LocalTime from '@/components/LocalTime';
import RsvpButton from './RsvpButton';
import { EVENT_KINDS } from '@/services/events';

export function EventDate({ iso }) {
  return (
    <div className="date" aria-hidden="true">
      <small>
        <LocalTime iso={iso} format="month" />
      </small>
      <b>
        <LocalTime iso={iso} format="dom" />
      </b>
    </div>
  );
}

export function StatusChip({ status }) {
  if (status === 'live')
    return (
      <span className="livechip">
        <i /> Live now
      </span>
    );
  if (status === 'cancelled') return <span className="evchip off">Cancelled</span>;
  if (status === 'ended') return <span className="evchip">Ended</span>;
  return null;
}

/** One event in a list: date, name, what it is, and an RSVP button. */
export default function EventRow({ e, compact = false, rsvp = true }) {
  const kind = EVENT_KINDS[e.kind] || EVENT_KINDS.discussion;
  const iso = new Date(e.startsAt).toISOString();
  return (
    <div className={`ev ${compact ? 'compact' : ''}`}>
      <EventDate iso={iso} />
      <div className="evinfo">
        <Link href={`/community/events/${e.id}`} className="evname">
          {e.name}
        </Link>
        <div className="evmeta">
          <StatusChip status={e.status} />
          <span>
            <Icon name={kind.icon} /> {kind.label}
          </span>
          {!compact && (
            <span>
              <Icon name="clock" /> <LocalTime iso={iso} format="time" />
            </span>
          )}
          {e.going > 0 && !compact && (
            <span>
              <Icon name="users" /> {e.going} going
            </span>
          )}
        </div>
        {e.subtitle && !compact && <div className="evsub">{e.subtitle}</div>}
      </div>
      {rsvp && (e.status === 'upcoming' || e.status === 'live') && (
        <RsvpButton eventId={e.id} going={e.mine} count={e.going} small />
      )}
    </div>
  );
}
