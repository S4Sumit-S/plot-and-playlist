// The header bell asks here for the unread count and latest notifications (signed-in members only).
import { getCurrentUser } from '@/lib/session';
import { listNotifications, unreadCount, describe, sendEventReminders } from '@/services/notifications';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ unread: 0, items: [] }, { status: 401 });
  const wantItems = new URL(request.url).searchParams.get('items') === '1';
  await sendEventReminders(user.id).catch((e) => console.error('event reminders failed', e));
  const [unread, rows] = await Promise.all([
    unreadCount(user.id),
    wantItems ? listNotifications(user.id, 8) : Promise.resolve([]),
  ]);
  const items = rows.map((n) => {
    const d = describe(n);
    return {
      id: n.id,
      unread: !n.readAt,
      createdAt: n.createdAt,
      actor: n.actor?.id ? { name: n.actor.name, username: n.actor.username, image: n.actor.image } : null,
      ...d,
    };
  });
  return Response.json({ unread, items }, { headers: { 'Cache-Control': 'no-store' } });
}
