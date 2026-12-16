import { notFound } from 'next/navigation';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { getCurrentUser } from '@/lib/session';
import CommunityGate from '@/components/community/Gate';
import Sidebar from '@/components/community/Sidebar';
import Composer from '@/components/community/Composer';
import Feed, { pageSize } from '@/components/community/Feed';
import ClubJoin from '@/components/community/ClubJoin';
import { getClub, listClubs, listPosts, topContributors, TAGS } from '@/services/community';

export const dynamic = 'force-dynamic';

const TABS = [
  ['latest', 'Latest'],
  ['trending', 'Trending'],
];

export async function generateMetadata({ params }) {
  const club = await getClub((await params).slug);
  return { title: club ? `${club.name} · Community` : 'Community' };
}

export default async function ClubPage({ params, searchParams }) {
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) return <CommunityGate callbackUrl={`/community/c/${slug}`} />;
  const viewer = { id: user.id, role: user.role };
  const club = await getClub(slug, viewer);
  if (!club) notFound();
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab : 'latest';
  const tag = TAGS.includes(sp.tag) ? sp.tag : null;
  const n = pageSize(sp.n);
  const [feed, clubs, contributors] = await Promise.all([
    listPosts({ viewer, clubId: club.id, tab, tag, limit: n }),
    listClubs(viewer),
    topContributors(5),
  ]);
  const path = `/community/c/${club.slug}`;

  return (
    <>
      <section className="clubhero" style={{ background: club.background }}>
        <div className="wrap">
          <Link className="back" href="/community">
            <Icon name="arrowL" /> Community
          </Link>
          <div className="clubhero-in">
            <span className="bigicon" aria-hidden>
              <Icon name={club.icon || 'users'} />
            </span>
            <div>
              <h1>{club.name}</h1>
              <p>{club.description}</p>
              <p className="meta">
                <Icon name="users" /> {club.members} member{club.members === 1 ? '' : 's'} ·{' '}
                <Icon name="msg" /> {club.posts} post{club.posts === 1 ? '' : 's'}
              </p>
            </div>
            <ClubJoin clubId={club.id} joined={club.joined} signedIn slug={club.slug} />
          </div>
        </div>
      </section>
      <div className="wrap">
        <div className="comm two-col">
          <Sidebar
            clubs={clubs}
            contributors={contributors}
            tags={TAGS}
            activeTag={tag}
            activeClub={club.id}
            basePath={path}
          />
          <div className="cmain">
            <Composer
              user={{ name: user.name, image: user.image, username: user.username }}
              clubs={clubs.map((c) => ({ id: c.id, name: c.name }))}
              clubId={club.id}
              returnTo={path}
            />
            <Feed
              posts={feed.posts}
              more={feed.more}
              viewer={viewer}
              tab={tab}
              tag={tag}
              n={n}
              path={path}
              tabs={TABS}
            />
          </div>
        </div>
      </div>
    </>
  );
}
