import Link from 'next/link';
import Icon from '@/components/Icon';
import { badgesFor, awardBadges } from '@/services/badges';

/** The overview's badge box: latest earned badges first, then the next ones to aim for. */
export default async function BadgePreview({ user, base, isOwner }) {
  if (isOwner) await awardBadges(user.id); // catches up on anything earned before badges existed
  const all = await badgesFor(user.id);
  if (!all.length) return null;
  const earned = all.filter((b) => b.earnedAt).sort((a, b) => new Date(b.earnedAt) - new Date(a.earnedAt));
  const shown = [...earned, ...(isOwner ? all.filter((b) => !b.earnedAt) : [])].slice(0, 4);
  return (
    <section className="panel box">
      <h2 className="h2">
        Badges <small className="muted">· {earned.length}</small>
      </h2>
      {shown.length ? (
        <div className="ach">
          {shown.map((b) => (
            <div key={b.id} className={b.earnedAt ? 'earned' : 'locked'} title={b.description}>
              <span className="shield" style={{ background: b.background }}>
                <Icon name={b.icon} />
              </span>
              <b>{b.name}</b>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted empty">No badges yet.</p>
      )}
      <Link href={`${base}?tab=badges`} className="linkbtn">
        All badges
      </Link>
    </section>
  );
}
