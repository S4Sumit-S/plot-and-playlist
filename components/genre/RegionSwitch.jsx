import Link from 'next/link';
import { REGIONS, regionQuery } from '@/lib/genres';

/** Hollywood / Bollywood switch under the Movies & Series genre tabs. */
export default function RegionSwitch({ section, genre, region, counts }) {
  return (
    <nav className="regionsw" aria-label="Hollywood or Bollywood">
      {REGIONS.map(([r, label]) => (
        <Link
          key={r}
          href={`/${section}/${genre}${regionQuery(r)}`}
          scroll={false}
          className={r === region ? 'on' : ''}
          aria-current={r === region ? 'page' : undefined}
        >
          {label}
          {counts && <span className="rcount">{counts[r]}</span>}
        </Link>
      ))}
    </nav>
  );
}
