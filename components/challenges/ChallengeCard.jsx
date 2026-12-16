import Link from 'next/link';
import Icon from '@/components/Icon';
import LocalTime from '@/components/LocalTime';
import { daysLeft, percent } from '@/lib/challenge-rules';

const DAY = 86_400_000;

/** The colourful challenge card used on the challenges page and in the community sidebar. */
export default function ChallengeCard({ c, compact = false }) {
  const pct = percent(c.progress, c.goal);
  const left = c.joined ? daysLeft(c, c.joinedAt) : null;
  let sub;
  if (c.joined && c.completedAt)
    sub = (
      <>
        Completed! {Math.min(c.progress, c.goal)} of {c.goal} {c.unit}
      </>
    );
  else if (c.joined)
    sub = (
      <>
        {Math.min(c.progress, c.goal)} of {c.goal} {c.unit}
        {c.phase === 'upcoming' ? (
          <>
            {' '}
            · starts <LocalTime iso={c.startsAt} format="date" utc />
          </>
        ) : left !== null ? (
          ` · ${left} day${left === 1 ? '' : 's'} left`
        ) : (
          ''
        )}
      </>
    );
  else if (c.phase === 'ended') sub = 'Ended';
  else if (c.phase === 'upcoming')
    sub = (
      <>
        Starts <LocalTime iso={c.startsAt} format="date" utc /> · {c.participants} joined
      </>
    );
  else
    sub = (
      <>
        {c.durationDays && !c.endsAt ? (
          `${c.durationDays} days`
        ) : c.endsAt ? (
          <>
            Until{' '}
            <LocalTime
              iso={new Date(new Date(c.endsAt).getTime() - DAY / 2).toISOString()}
              format="date"
              utc
            />
          </>
        ) : (
          'No deadline'
        )}{' '}
        · {c.participants} taking part
      </>
    );
  return (
    <Link
      href={`/community/challenges/${c.slug}`}
      className={`chal ${compact ? 'compact' : ''} ${c.completedAt ? 'done' : ''}`}
      style={{ background: c.background || 'linear-gradient(110deg,#6b4fc8,#2a1a5a)' }}
    >
      <span className="art" aria-hidden="true">
        <Icon name={c.icon || 'trophy'} />
      </span>
      <h4>{c.name}</h4>
      <div className="chal-sub">{sub}</div>
      {c.joined && (
        <div className="pbar" aria-label={`${pct}% done`}>
          <span>
            <i style={{ width: `${pct}%` }} />
          </span>
        </div>
      )}
      {c.completedAt && (
        <span className="chal-done" aria-hidden="true">
          <Icon name="award" />
        </span>
      )}
      <span className="go" aria-hidden="true">
        <Icon name="chevR" />
      </span>
    </Link>
  );
}
