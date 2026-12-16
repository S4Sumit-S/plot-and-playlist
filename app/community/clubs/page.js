import Link from 'next/link';
import Icon from '@/components/Icon';
import { getCurrentUser } from '@/lib/session';
import CommunityGate from '@/components/community/Gate';
import CommunityHero from '@/components/community/Hero';
import ClubThumb from '@/components/community/ClubThumb';
import ClubJoin from '@/components/community/ClubJoin';
import { listClubs } from '@/services/community';

export const metadata = { title: 'Clubs · Community' };
export const dynamic = 'force-dynamic';

export default async function ClubsPage() {
  const user = await getCurrentUser();
  if (!user) return <CommunityGate callbackUrl="/community/clubs" />;
  const clubs = await listClubs({ id: user.id });
  return (
    <>
      <CommunityHero
        title="Story Clubs"
        sub="Find your people: join clubs for the genres and stories you love."
        compact
      />
      <div className="wrap">
        <div className="clubgrid">
          {clubs.map((c) => (
            <article key={c.id} className="panel clubtile">
              <Link href={`/community/c/${c.slug}`} className="club">
                <ClubThumb club={c} />
                <span>
                  <b>{c.name}</b>
                  <small>
                    <Icon name="users" /> {c.members} · <Icon name="msg" /> {c.posts}
                  </small>
                </span>
              </Link>
              <p className="muted">{c.description}</p>
              <div className="row-start">
                <ClubJoin clubId={c.id} joined={c.joined} signedIn slug={c.slug} small />
                <Link className="btn btn-ol btn-sm" href={`/community/c/${c.slug}`}>
                  Open
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
