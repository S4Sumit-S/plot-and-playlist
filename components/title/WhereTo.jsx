import Icon from '@/components/Icon';
import { whereTo } from '@/lib/where-to';
import { WhereToClicks } from '@/components/analytics/Track';

/** "Where to read / watch" links on title pages. */
export default function WhereTo({ title, country }) {
  const links = whereTo(title, country);
  const book = title.type === 'Book';
  return (
    <section className="panel box whereto" aria-labelledby="where-h">
      <h2 id="where-h" className="h2">
        <Icon name={book ? 'book' : 'tv'} /> Where to {book ? 'read' : 'watch'}
      </h2>
      <WhereToClicks type={title.type} slug={title.slug}>
        <ul>
          {links.map((l) => (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noopener noreferrer nofollow" data-provider={l.label}>
                <Icon name={l.icon} />
                <span>
                  <b>{l.label}</b>
                  <small>{l.note}</small>
                </span>
                <Icon name="arrowR" className="ext" />
              </a>
            </li>
          ))}
        </ul>
      </WhereToClicks>
      <p className="muted small">These open other websites. We don’t share anything about you with them.</p>
    </section>
  );
}
