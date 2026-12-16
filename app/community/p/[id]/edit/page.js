import { notFound } from 'next/navigation';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { requireUser } from '@/lib/session';
import Composer from '@/components/community/Composer';
import { getPost, listClubs } from '@/services/community';

export const metadata = { title: 'Edit post' };
export const dynamic = 'force-dynamic';

export default async function EditPostPage({ params }) {
  const { id } = await params;
  const user = await requireUser(`/community/p/${id}/edit`);
  const viewer = { id: user.id, role: user.role };
  const [post, clubs] = await Promise.all([getPost(id, viewer), listClubs(viewer)]);
  // Only the author edits a post (moderators can hide or delete it instead).
  if (!post || post.eventId || post.author.id !== user.id) notFound();
  return (
    <div className="wrap postpage narrow">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href={`/community/p/${post.id}`}>
          <Icon name="arrowL" /> Back to the post
        </Link>
      </nav>
      <Composer
        user={{ name: user.name, image: user.image, username: user.username }}
        clubs={clubs.map((c) => ({ id: c.id, name: c.name }))}
        post={post}
      />
      {post.poll && <p className="muted small">Polls can’t be changed once they’re posted.</p>}
    </div>
  );
}
