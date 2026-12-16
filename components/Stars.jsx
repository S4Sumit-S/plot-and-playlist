import Icon from './Icon';

/** Read-only stars for a 0–5 value, in halves. */
export default function Stars({ value, size = 16, className = '' }) {
  const v = Math.round((value || 0) * 2) / 2;
  return (
    <span
      className={`stars ${className}`}
      style={{ '--s': `${size}px` }}
      aria-label={`${v} out of 5 stars`}
      role="img"
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="st">
          <Icon name="star" className="star off" />
          {v >= i ? (
            <Icon name="star" className="star on" />
          ) : v >= i - 0.5 ? (
            <span className="halfclip">
              <Icon name="star" className="star on" />
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}
