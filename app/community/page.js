import { getCurrentUser } from '@/lib/session';
import FeatureStrip from '@/components/FeatureStrip';
import CommunityGate from '@/components/community/Gate';
import CommunityHero from '@/components/community/Hero';
import Sidebar from '@/components/community/Sidebar';
import RightCol from '@/components/community/RightCol';
import Composer from '@/components/community/Composer';
import Feed, { FEED_TABS, pageSize } from '@/components/community/Feed';
import { listPosts, listClubs, topContributors, whoToFollow, TAGS } from '@/services/community';
import { getCatalog } from '@/services/catalog';
import { listChallenges } from '@/services/challenges';
import { listEvents } from '@/services/events';

export const metadata = { title: 'Community' };
export const dynamic = 'force-dynamic';

export default async function CommunityPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) return <CommunityGate />;
  const sp = await searchParams;
  const tab = FEED_TABS.some(([k]) => k === sp.tab) ? sp.tab : 'trending';
  const tag = TAGS.includes(sp.tag) ? sp.tag : null;
  const n = pageSize(sp.n);
  const viewer = { id: user.id, role: user.role };

  // A "Discuss" link from a title page opens the composer with that title linked.
  let titles = [];
  if (typeof sp.title === 'string') {
    const t = (await getCatalog()).bySlug?.get(sp.title);
    if (t) titles = [{ id: t.id, title: t.title, type: t.type }];
  }

  const [feed, clubs, contributors, people, popular, challenges, events] = await Promise.all([
    listPosts({ viewer, tab, tag, limit: n }),
    listClubs(viewer),
    topContributors(5),
    whoToFollow(viewer, 4),
    listPosts({ viewer, tab: 'trending', limit: 5 }),
    listChallenges(viewer),
    listEvents({ viewer, limit: 3 }),
  ]);
  // Joined (unfinished) challenges first, then open ones to try.
  const sideChallenges = [
    ...challenges.filter((c) => c.joined && !c.completedAt && c.phase !== 'ended'),
    ...challenges.filter((c) => !c.joined && c.phase === 'open'),
  ].slice(0, 3);

  return (
    <>
      <CommunityHero sub="A space for fellow story lovers to discuss, discover, recommend and geek out over their favourite reads and watches." />
      <div className="wrap">
        <FeatureStrip
          style={{ marginTop: -36 }}
          items={[
            { icon: 'msg', label: 'Discuss & Debate' },
            { icon: 'star', label: 'Share Recommendations' },
            { icon: 'users', label: 'Join Story Clubs' },
            { icon: 'trophy', label: 'Take on Challenges', href: '/community/challenges' },
            { icon: 'cal', label: 'Join Events', href: '/community/events' },
          ]}
        />
        <div className="comm">
          <Sidebar clubs={clubs} contributors={contributors} tags={TAGS} activeTag={tag} />
          <div className="cmain">
            <Composer
              user={{ name: user.name, image: user.image, username: user.username }}
              clubs={clubs.map((c) => ({ id: c.id, name: c.name }))}
              titles={titles}
              open={titles.length > 0 || sp.compose === '1'}
            />
            <Feed posts={feed.posts} more={feed.more} viewer={viewer} tab={tab} tag={tag} n={n} />
          </div>
          <RightCol
            people={people}
            popular={popular.posts.filter((p) => p.likes + p.comments > 0)}
            challenges={sideChallenges}
            events={events}
            signedIn
          />
        </div>
      </div>
    </>
  );
}
