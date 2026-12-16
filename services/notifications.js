// Notifications: "Aanya liked your post", "Rohan replied to you", "Priya followed you".
// Some come from the app itself (badges, finished challenges, event reminders); those have no actor.
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

const N = schema.notifications;
const U = schema.users;

/** Adds a notification for `userId` (never for your own actions). */
export async function notify(userId, actorId, type, data = {}) {
  if (!userId || userId === actorId) return;
  await db.insert(N).values({ userId, actorId: actorId || null, type, data });
}

// Notifications from the app have no actor; others are dropped if the actor has been suspended.
const shown = or(isNull(N.actorId), eq(U.isBanned, false));

/** Takes a notification back (e.g. after an unlike), so people aren't told about things that were undone. */
export async function unnotify(userId, actorId, type, match = {}) {
  const conds = [eq(N.userId, userId), eq(N.actorId, actorId), eq(N.type, type)];
  for (const [k, v] of Object.entries(match)) conds.push(sql`${N.data}->>${k} = ${v}`);
  await db.delete(N).where(and(...conds));
}

export async function unreadCount(userId) {
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(N)
    .leftJoin(U, eq(U.id, N.actorId))
    .where(and(eq(N.userId, userId), isNull(N.readAt), shown));
  return n;
}

/** Latest notifications with who did it. Suspended members' actions are left out. */
export async function listNotifications(userId, limit = 30) {
  return db
    .select({
      id: N.id,
      type: N.type,
      data: N.data,
      readAt: N.readAt,
      createdAt: N.createdAt,
      actor: { id: U.id, name: U.name, username: U.username, image: U.image },
    })
    .from(N)
    .leftJoin(U, eq(U.id, N.actorId))
    .where(and(eq(N.userId, userId), shown))
    .orderBy(desc(N.createdAt))
    .limit(Math.min(limit, 200));
}

export async function markAllRead(userId) {
  await db
    .update(N)
    .set({ readAt: new Date() })
    .where(and(eq(N.userId, userId), isNull(N.readAt)));
}

/**
 * "Starting soon" reminders for events this member said they'd go to. There's no background job:
 * this runs whenever the member's browser checks for notifications (every 30 seconds while the
 * site is open), so the reminder appears within the hour before the event, or as soon as they
 * next visit while it's still on.
 */
export async function sendEventReminders(userId) {
  if (!userId) return 0;
  const { rows } = await db.execute(sql`
    update event_rsvps r set reminded_at = now()
    from events e
    where r.event_id = e.id and r.user_id = ${userId} and r.reminded_at is null and e.is_cancelled = false
      and e.starts_at <= now() + interval '60 minutes'
      and coalesce(e.ends_at, e.starts_at + interval '3 hours') > now()
    returning e.id, e.name, e.starts_at`);
  for (const e of rows)
    await notify(userId, null, 'event_reminder', {
      eventId: e.id,
      name: e.name,
      startsAt: new Date(e.starts_at).toISOString(),
    });
  return rows.length;
}

/** Text and link for one notification. Pure, so it can be tested and used anywhere. */
export function describe(n, now = new Date()) {
  const who = n.actor?.name || n.actor?.username || 'Someone';
  const d = n.data || {};
  const post = d.postId ? `/community/p/${d.postId}${d.commentId ? `#c-${d.commentId}` : ''}` : null;
  switch (n.type) {
    case 'like_post':
      return { icon: 'heart', who, text: 'liked your post', subject: d.heading, href: post };
    case 'like_comment':
      return { icon: 'heart', who, text: 'liked your comment on', subject: d.heading, href: post };
    case 'comment':
      return { icon: 'msg', who, text: 'commented on your post', subject: d.heading, href: post };
    case 'reply':
      return { icon: 'msg', who, text: 'replied to your comment on', subject: d.heading, href: post };
    case 'follow':
      return {
        icon: 'users',
        who,
        text: 'started following you',
        subject: null,
        href: `/u/${n.actor?.username}`,
      };
    case 'badge':
      return {
        icon: 'award',
        who: 'You',
        text: 'earned a badge:',
        subject: d.name,
        href: '/profile?tab=badges',
      };
    case 'challenge_done':
      return {
        icon: 'trophy',
        who: 'You',
        text: 'completed the challenge',
        subject: d.name,
        href: d.slug ? `/community/challenges/${d.slug}` : '/community/challenges',
      };
    case 'event_reminder': {
      const started = d.startsAt && new Date(d.startsAt) <= now;
      return {
        icon: 'cal',
        who: d.name || 'An event',
        text: started
          ? 'has started. Come and join the discussion!'
          : 'starts soon. You said you’d be there!',
        subject: null,
        href: d.eventId ? `/community/events/${d.eventId}` : '/community/events',
      };
    }
    default:
      return { icon: 'bell', who, text: 'did something new', subject: null, href: '/community' };
  }
}
