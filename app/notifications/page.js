import Link from 'next/link';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { requireUser } from '@/lib/session';
import { listNotifications, markAllRead, describe, sendEventReminders } from '@/services/notifications';
import { timeAgo } from '@/components/profile/time';

export const metadata = { title: 'Notifications' };
export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const user = await requireUser('/notifications');
  await sendEventReminders(user.id).catch(() => {});
  const items = await listNotifications(user.id, 100);
  // Opening this page counts as reading them (the list above still shows which were new).
  await markAllRead(user.id);
  return (
    <div className="wrap narrow notespage">
      <h1 className="pagetitle">
        <Icon name="bell" /> Notifications
      </h1>
      {items.length === 0 ? (
        <div className="panel box empty muted">
          Nothing yet. Likes, replies, new followers, badges and event reminders will show up here.{' '}
          <Link href="/community">Go to the Community</Link>
        </div>
      ) : (
        <ul className="panel notelist">
          {items.map((n) => {
            const d = describe(n);
            return (
              <li key={n.id} className={n.readAt ? '' : 'unread'}>
                <Link href={d.href || '/community'}>
                  {n.actor?.id ? (
                    <Avatar name={n.actor.name} image={n.actor.image} username={n.actor.username} />
                  ) : (
                    <span className="nicon">
                      <Icon name={d.icon} />
                    </span>
                  )}
                  <span>
                    <b>{d.who}</b> {d.text}
                    {d.subject && <> “{d.subject}”</>}
                    <small>
                      <Icon name={d.icon} /> {timeAgo(n.createdAt)}
                    </small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
