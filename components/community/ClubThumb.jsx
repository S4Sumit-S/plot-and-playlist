import Icon from '@/components/Icon';

/** The coloured square with a club's icon. */
export default function ClubThumb({ club, size = 'md' }) {
  return (
    <span className={`th th-${size}`} style={{ background: club.background || 'var(--wine)' }} aria-hidden>
      <Icon name={club.icon || 'users'} />
    </span>
  );
}
