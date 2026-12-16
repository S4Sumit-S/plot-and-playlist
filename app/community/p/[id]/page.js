import { cache } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import { getCurrentUser } from '@/lib/session';
import CommunityGate from '@/components/community/Gate';
import PostCard from '@/components/community/PostCard';
import Comments from '@/components/community/Comments';
import ClubThumb from '@/components/community/ClubThumb';
import ClubJoin from '@/components/community/ClubJoin';
import { getPost, listComments, listPosts, listClubs } from '@/services/community';
import { TrackOnMount } from '@/components/analytics/Track';

export const dynamic = 'force-dynamic';

const load = cache(async (id) => {
  const user = await getCurrentUser();
  if (!user) return { user: null };
  const viewer = { id: user.id, role: user.role };
  return { user, viewer, post: await getPost(id, viewer) };
});

export async function generateMetadata({ params }) {
  const { post } = await load((await params).id);
  return post ? { title: post.heading, robots: { index: false } } : { title: 'Community' };
}

export default async function PostPage({ params, searchParams }) {
  const { id } = await params;
  const { user, viewer, post } = await load(id);
  if (!user)
    return <CommunityGate callbackUrl={`/community/p/${id}`} title="Log in to read this discussion" />;
  if (!post) notFound();
  // Event threads live on their event's page.
  if (post.eventId)
    redirect(
      `/community/events/${post.eventId}${post.eventStageId ? `?stage=${post.eventStageId}#stage-${post.eventStageId}` : '#thread'}`,
    );
  const sp = await searchParams;
  const [comments, related, clubs] = await Promise.all([
    listComments(post.id, viewer),
    post.club ? listPosts({ viewer, clubId: post.club.id, tab: 'latest', limit: 6 }) : { posts: [] },
    post.club ? listClubs(viewer) : [],
  ]);
  const club = post.club ? clubs.find((c) => c.id === post.club.id) : null;

  return (
    <div className="wrap postpage">
      <TrackOnMount event="post_view" />
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/community">
          <Icon name="arrowL" /> Community
        </Link>
        {post.club && (
          <>
            {' / '}
            <Link href={`/community/c/${post.club.slug}`}>{post.club.name}</Link>
          </>
        )}
      </nav>
      {(sp.saved || sp.posted) && (
        <p className="ok toast" role="status">
          ✓ {sp.posted ? 'Posted! Your post is live.' : 'Changes saved.'}
        </p>
      )}
      <div className="postgrid">
        <div className="cmain">
          <PostCard post={post} viewer={viewer} full />
          <Comments postId={post.id} comments={comments} viewer={viewer} />
        </div>
        <aside className="rcol">
          {club && (
            <section className="panel box clubcard">
              <div className="club">
                <ClubThumb club={club} />
                <span>
                  <b>{club.name}</b>
                  <small>
                    <Icon name="users" /> {club.members} member{club.members === 1 ? '' : 's'}
                  </small>
                </span>
              </div>
              <p className="muted">{club.description}</p>
              <div className="row-start">
                <ClubJoin clubId={club.id} joined={club.joined} signedIn slug={club.slug} small />
                <Link className="btn btn-ol btn-sm" href={`/community/c/${club.slug}`}>
                  Open club
                </Link>
              </div>
            </section>
          )}
          {related.posts.filter((p) => p.id !== post.id).length > 0 && (
            <section className="panel box">
              <h2 className="h2">More in {post.club.name}</h2>
              <ol className="poplist">
                {related.posts
                  .filter((p) => p.id !== post.id)
                  .slice(0, 5)
                  .map((p) => (
                    <li key={p.id}>
                      <Link href={`/community/p/${p.id}`}>
                        <b>{p.heading}</b>
                        <small>
                          <Icon name="heart" /> {p.likes} · <Icon name="msg" /> {p.comments}
                        </small>
                      </Link>
                    </li>
                  ))}
              </ol>
            </section>
          )}
          <section className="panel box">
            <h2 className="h2">Community guidelines</h2>
            <ul className="rules">
              <li>Be kind. Disagree with ideas, not people.</li>
              <li>Mark spoilers. Not everyone has finished it yet.</li>
              <li>No spam or self-promotion.</li>
              <li>See something wrong? Use “Report” in the ⋯ menu.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
