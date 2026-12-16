import Link from 'next/link';
import Icon from '../Icon';

const LINKS = [
  ['/admin', 'Overview', 'chart'],
  ['/admin/titles', 'Titles', 'layers'],
  ['/admin/titles/new', 'Add title', 'plus'],
  ['/admin/import', 'Import', 'search'],
  ['/admin/users', 'Users', 'users'],
  ['/admin/reports', 'Reports', 'eyeoff'],
  ['/admin/events', 'Events', 'cal'],
  ['/admin/challenges', 'Challenges', 'trophy'],
];
const STAFF = new Set(['/admin/reports', '/admin/events', '/admin/challenges']);

/** Moderators see Reports, Events and Challenges; admins see everything. */
export default function AdminNav({ active, role = 'ADMIN', openReports = 0 }) {
  const links = role === 'ADMIN' ? LINKS : LINKS.filter(([href]) => STAFF.has(href));
  return (
    <nav className="adminnav" aria-label="Admin">
      <b>
        <Icon name="gear" /> Admin
      </b>
      {links.map(([href, label, icon]) => (
        <Link key={href} href={href} className={active === href ? 'on' : ''}>
          <Icon name={icon} /> {label}
          {href === '/admin/reports' && openReports > 0 && <span className="navcount">{openReports}</span>}
        </Link>
      ))}
    </nav>
  );
}
