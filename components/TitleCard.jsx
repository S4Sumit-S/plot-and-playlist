import Link from 'next/link';
import Cover from './Cover';
import Icon from './Icon';

export function Rating({ title }) {
  return (
    <>
      <Icon name="star" className="star" /> <b>{title.rating.toFixed(1)}</b> | {title.type}
    </>
  );
}

/** Cover + rating card; links to the title's page. */
export default function TitleCard({ title }) {
  return (
    <Link
      className="tc"
      href={`/title/${title.slug}`}
      data-type={title.type}
      prefetch={false}
      aria-label={`${title.title} (${title.type})`}
    >
      <Cover title={title} />
      <div className="meta">
        <Rating title={title} />
      </div>
    </Link>
  );
}
