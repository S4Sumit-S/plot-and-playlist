const initials = (name = '') =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

const COLORS = ['#7a1530', '#c2284a', '#2f6f68', '#6b4fc8', '#b8701a', '#0f7f92', '#3a4a5a', '#8a3a5a'];
const colorFor = (s = '') => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

/** Round profile photo, or coloured initials when there's no photo. */
export default function Avatar({ name, image, username, size = 38, className = '' }) {
  return (
    <span
      className={`ava ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: image ? 'transparent' : colorFor(username || name),
      }}
      aria-hidden
    >
      {image ? <img src={image} alt="" width={size} height={size} /> : initials(name)}
    </span>
  );
}
