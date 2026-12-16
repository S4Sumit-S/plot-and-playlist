import Link from 'next/link';
import Cover from '@/components/Cover';
import Stars from '@/components/Stars';
import Spoiler from '@/components/library/Spoiler';
import { userReviews } from '@/services/library';

export default async function ReviewsTab({ user, isOwner }) {
  const reviews = await userReviews(user.id);
  return (
    <section className="panel box pmain">
      <h2 className="h2">
        Ratings &amp; Reviews <small className="muted">· {reviews.length}</small>
      </h2>
      {!reviews.length && (
        <p className="muted empty">
          {isOwner ? 'Rate any title from its page and it will show up here.' : 'No ratings yet.'}
        </p>
      )}
      {reviews.map((r) => (
        <article key={r.titleId} className="hrow review">
          <Link href={`/title/${r.title.slug}#reviews`}>
            <Cover title={r.title} small />
          </Link>
          <div>
            <Link href={`/title/${r.title.slug}#reviews`}>
              <b>{r.title.title}</b>
            </Link>
            <div>
              <Stars value={r.rating} />{' '}
              <small className="muted">{r.updatedAt.toLocaleDateString('en-GB')}</small>
            </div>
            {r.body && (r.spoiler ? <Spoiler>{r.body}</Spoiler> : <p className="rv-body">{r.body}</p>)}
          </div>
        </article>
      ))}
    </section>
  );
}
