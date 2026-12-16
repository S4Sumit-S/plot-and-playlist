import Link from 'next/link';
import Icon from '@/components/Icon';
import { getCurrentUser, isStaff } from '@/lib/session';
import CommunityGate from '@/components/community/Gate';
import CommunityHero from '@/components/community/Hero';
import ChallengeCard from '@/components/challenges/ChallengeCard';
import { listChallenges } from '@/services/challenges';

export const metadata = { title: 'Challenges · Community' };
export const dynamic = 'force-dynamic';

export default async function ChallengesPage() {
  const user = await getCurrentUser();
  if (!user) return <CommunityGate callbackUrl="/community/challenges" title="Log in to join challenges" />;
  const all = await listChallenges({ id: user.id, role: user.role });
  const mine = all.filter((c) => c.joined);
  const open = all.filter((c) => !c.joined && c.phase !== 'ended');
  const ended = all.filter((c) => !c.joined && c.phase === 'ended');
  return (
    <>
      <CommunityHero
        title="Challenges"
        sub="Set yourself a goal, log what you read and watch, and see how you stack up. Progress comes from your shelves: mark things as Finished and they count."
        compact
      />
      <div className="wrap chpage">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/community">
            <Icon name="arrowL" /> Community
          </Link>
          {isStaff(user) && (
            <Link className="linkbtn staff-link" href="/admin/challenges">
              <Icon name="gear" /> Manage challenges
            </Link>
          )}
        </nav>
        {mine.length > 0 && (
          <section aria-labelledby="mine-h">
            <h2 id="mine-h" className="h2">
              Your challenges
            </h2>
            <div className="chgrid">
              {mine.map((c) => (
                <ChallengeCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        )}
        <section aria-labelledby="open-h">
          <h2 id="open-h" className="h2">
            {mine.length ? 'More to join' : 'Pick a challenge'}
          </h2>
          {open.length ? (
            <div className="chgrid">
              {open.map((c) => (
                <ChallengeCard key={c.id} c={c} />
              ))}
            </div>
          ) : (
            <p className="muted">You’ve joined every challenge that’s running. Impressive!</p>
          )}
        </section>
        {ended.length > 0 && (
          <section aria-labelledby="ended-h">
            <h2 id="ended-h" className="h2">
              Finished challenges
            </h2>
            <div className="chgrid faded">
              {ended.map((c) => (
                <ChallengeCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        )}
        <p className="muted small honour">
          <Icon name="check" /> Challenges work on the honour system, like a reading journal: we count what
          you log. To keep leaderboards fair, each title counts once and only a few things count per day.
        </p>
      </div>
    </>
  );
}
