import Link from 'next/link';
import Icon from '@/components/Icon';
import { badgesFor, badgeMetrics, awardBadges } from '@/services/badges';
import { memberChallenges } from '@/services/challenges';
import { badgeProgress } from '@/lib/badges';

const when = (d) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default async function BadgesTab({ user, isOwner }) {
  // Catch up on anything earned before badges existed (or since the last check).
  if (isOwner) await awardBadges(user.id);
  const [badges, metrics, challenges] = await Promise.all([
    badgesFor(user.id),
    isOwner ? badgeMetrics(user.id) : null,
    memberChallenges(user.id),
  ]);
  const earned = badges.filter((b) => b.earnedAt);
  const locked = badges.filter((b) => !b.earnedAt);
  const first = (user.name || user.username).split(' ')[0];
  return (
    <div className="pmain">
      <section className="panel box">
        <h2 className="h2">
          Badges{' '}
          <small className="muted">
            · {earned.length} of {badges.length}
          </small>
        </h2>
        <p className="muted">
          {isOwner
            ? 'Badges are earned automatically as you read, watch, review and take part.'
            : `Badges ${first} has earned on The Plot & Playlist.`}
        </p>
        {earned.length > 0 && (
          <div className="ach big">
            {earned.map((b) => (
              <div key={b.id} className="earned">
                <span className="shield" style={{ background: b.background }}>
                  <Icon name={b.icon} />
                </span>
                <b>{b.name}</b>
                <span className="muted">{b.description}</span>
                <small className="muted">Earned {when(b.earnedAt)}</small>
              </div>
            ))}
          </div>
        )}
        {earned.length === 0 && !isOwner && <p className="muted empty">No badges yet.</p>}
        {(isOwner || earned.length > 0) && locked.length > 0 && (
          <>
            <h3 className="h3 mt">{isOwner ? 'Still to earn' : 'Not yet earned'}</h3>
            <div className="ach big">
              {locked.map((b) => {
                const p = metrics && badgeProgress(b.slug, metrics);
                return (
                  <div key={b.id} className="locked">
                    <span className="shield" style={{ background: b.background }}>
                      <Icon name={b.icon} />
                    </span>
                    <b>{b.name}</b>
                    <span className="muted">{b.description}</span>
                    {p && p.need > 1 && (
                      <span className="pbar mini" aria-label={`${p.have} of ${p.need}`}>
                        <span>
                          <i style={{ width: `${(p.have / p.need) * 100}%` }} />
                        </span>
                        <small>
                          {p.have}/{p.need}
                        </small>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="panel box">
        <h2 className="h2">Challenges</h2>
        {challenges.length === 0 ? (
          <p className="muted empty">
            {isOwner ? (
              <>
                You haven’t joined any challenges yet.{' '}
                <Link className="talklink" href="/community/challenges">
                  Find one
                </Link>
              </>
            ) : (
              `${first} hasn’t joined any challenges yet.`
            )}
          </p>
        ) : (
          <ul className="pchals">
            {challenges.map((c) => (
              <li key={c.slug}>
                <Link href={`/community/challenges/${c.slug}`}>
                  <span className="pchal-ic" style={{ background: c.background }}>
                    <Icon name={c.icon || 'trophy'} />
                  </span>
                  <span className="pchal-main">
                    <b>{c.name}</b>
                    <span className="pbar mini">
                      <span>
                        <i style={{ width: `${Math.min(100, (c.progress / c.goal) * 100)}%` }} />
                      </span>
                      <small>
                        {Math.min(c.progress, c.goal)}/{c.goal} {c.unit}
                      </small>
                    </span>
                  </span>
                  {c.completedAt && <Icon name="award" title="Completed" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
