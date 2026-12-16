import Link from 'next/link';
import Icon from '@/components/Icon';
import PostCard from '@/components/community/PostCard';
import { listPosts } from '@/services/community';

/** A member's community posts, newest first. */
export default async function PostsTab({ user, viewer, isOwner }) {
  const { posts } = await listPosts({ viewer, authorId: user.id, tab: 'latest', limit: 50 });
  const first = (user.name || user.username).split(' ')[0];
  return (
    <section className="cmain" aria-labelledby="posts-h">
      <div className="panel box" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="posts-h" className="h2" style={{ flex: 1 }}>
          <Icon name="msg" /> {isOwner ? 'My Posts' : `${first}'s Posts`}
        </h2>
        {isOwner && (
          <Link className="btn btn-p btn-sm" href="/community?compose=1">
            <Icon name="plus" /> New post
          </Link>
        )}
      </div>
      {posts.length === 0 ? (
        <div className="panel post empty muted" style={{ textAlign: 'center' }}>
          {isOwner ? 'You haven’t posted in the Community yet.' : `${first} hasn’t posted yet.`}
        </div>
      ) : (
        posts.map((p) => <PostCard key={p.id} post={p} viewer={viewer} />)
      )}
    </section>
  );
}
