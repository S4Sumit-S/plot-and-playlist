import Icon from './Icon';
import CoverImage from './CoverImage';
import { coverFontSize, isLight } from '@/lib/cover-style';

/** Designed cover for a title, with the real cover on top when one exists. */
export default function Cover({ title: t, small = false, favourite = false }) {
  const [c0, c1] = t.colors || ['#7a1530', '#3a0d1d'];
  return (
    <div
      className="cover"
      data-cid={t.id}
      style={{ background: `linear-gradient(160deg,${c0},${c1})`, color: isLight(c0) ? '#3a0d1d' : '#fff' }}
    >
      <Icon name={t.motif} className="mot" />
      <div
        className={`ct ${t.font || 'f-serif'}`}
        style={{ fontSize: coverFontSize(t.title, t.font, small) }}
      >
        {t.title}
      </div>
      {!small && <div className="ca">{t.creator}</div>}
      <CoverImage src={t.coverUrl} />
      {favourite && (
        <span className="badge">
          <Icon name="heart" />
        </span>
      )}
    </div>
  );
}
