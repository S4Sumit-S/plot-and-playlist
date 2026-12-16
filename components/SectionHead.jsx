import Link from 'next/link';
import Icon from './Icon';

/** Section title with an optional icon and "View All" style link. */
export default function SectionHead({
  title,
  icon,
  href,
  linkText = 'View All',
  children,
  className = 'rowhead',
  id,
}) {
  return (
    <div className={`sec-head ${className}`}>
      <h2 className="h2" id={id}>
        {icon && <Icon name={icon} />}
        {title}
      </h2>
      <span className="sp" />
      {children}
      {href && (
        <Link className="link" href={href}>
          {linkText} <Icon name="arrowR" />
        </Link>
      )}
    </div>
  );
}
