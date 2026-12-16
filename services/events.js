// Events: watch-alongs, read-alongs, book-club schedules and release days.
// Nobody watches or reads here; members do that wherever they like and meet on the event page to talk.
// Each event has a discussion thread (a post that only shows on the event page); book-club stages
// get a thread each, which opens on the stage's date.
import { and, asc, desc, eq, gt, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { CommunityError, limit, mustBeMember } from './community';
import { getCatalog } from './catalog';

const E = schema.events;
const ST = schema.eventStages;
const RS = schema.eventRsvps;
const P = schema.posts;
const U = schema.users;
const CL = schema.communities;

const fail = (m) => {
  throw new CommunityError(m);
};
const isStaff = (u) => u?.role === 'ADMIN' || u?.role === 'MODERATOR';

export const EVENT_KINDS = {
  'watch-along': {
    label: 'Watch-along',
    icon: 'popcorn',
    verb: 'Watch it wherever you like, then talk here.',
  },
  'read-along': { label: 'Read-along', icon: 'book', verb: 'Read it wherever you like, then talk here.' },
  'book-club': {
    label: 'Book club',
    icon: 'users',
    verb: 'Read along with the schedule; each part opens on its date.',
  },
  release: {
    label: 'Release day',
    icon: 'sparkle',
    verb: 'Celebrate the release and share first reactions.',
  },
  discussion: { label: 'Discussion', icon: 'msg', verb: 'A live conversation at a set time.' },
};

const HOURS = 3_600_000;
/** When an event is over (3 hours after it starts unless it says otherwise). */
export const endOf = (e) =>
  e.endsAt ? new Date(e.endsAt) : new Date(new Date(e.startsAt).getTime() + 3 * HOURS);

/** upcoming | live | ended | cancelled */
export function statusOf(e, now = new Date()) {
  if (e.isCancelled) return 'cancelled';
  if (now < new Date(e.startsAt)) return 'upcoming';
  if (now < endOf(e)) return 'live';
  return 'ended';
}

const endExpr = sql`coalesce(${E.endsAt}, ${E.startsAt} + interval '3 hours')`;
const goingCount = sql`(select count(*)::int from event_rsvps r join users u on u.id = r.user_id
  where r.event_id = "events"."id" and u.is_banned = false)`;

function columns(viewerId) {
  return {
    id: E.id,
    name: E.name,
    subtitle: E.subtitle,
    description: E.description,
    kind: E.kind,
    startsAt: E.startsAt,
    endsAt: E.endsAt,
    isCancelled: E.isCancelled,
    discussionLocked: E.discussionLocked,
    titleId: E.titleId,
    createdById: E.createdById,
    going: goingCount,
    mine: viewerId
      ? sql`exists(select 1 from event_rsvps r where r.event_id = "events"."id" and r.user_id = ${viewerId})`
      : sql`false`,
    club: { id: CL.id, slug: CL.slug, name: CL.name, icon: CL.icon, background: CL.background },
  };
}

async function decorate(rows) {
  if (!rows.length) return [];
  const { byId } = await getCatalog();
  return rows.map((r) => {
    const t = r.titleId ? byId.get(r.titleId) : null;
    return {
      ...r,
      club: r.club?.id ? r.club : null,
      title: t || null,
      status: statusOf(r),
    };
  });
}

/**
 * Events list. when: upcoming (includes ones happening now) | past.
 * Optional titleId to find events about one title.
 */
export async function listEvents({ viewer = null, when = 'upcoming', titleId, limit: n = 30 } = {}) {
  const now = new Date();
  const where = [when === 'past' ? lte(endExpr, now) : gt(endExpr, now)];
  if (when !== 'past') where.push(eq(E.isCancelled, false));
  if (titleId) where.push(eq(E.titleId, titleId));
  const rows = await db
    .select(columns(viewer?.id))
    .from(E)
    .leftJoin(CL, eq(CL.id, E.communityId))
    .where(and(...where))
    .orderBy(when === 'past' ? desc(E.startsAt) : asc(E.startsAt))
    .limit(Math.min(n, 200));
  return decorate(rows);
}

/** One event with its stages, threads and some of the people going. */
export async function getEvent(id, viewer = null) {
  if (typeof id !== 'string' || id.length > 64) return null;
  const rows = await db
    .select(columns(viewer?.id))
    .from(E)
    .leftJoin(CL, eq(CL.id, E.communityId))
    .where(eq(E.id, id))
    .limit(1);
  const [event] = await decorate(rows);
  if (!event) return null;
  const [stages, threads, people] = await Promise.all([
    db.select().from(ST).where(eq(ST.eventId, id)).orderBy(asc(ST.position), asc(ST.opensAt)),
    db.select({ id: P.id, stageId: P.eventStageId }).from(P).where(eq(P.eventId, id)),
    db
      .select({ id: U.id, name: U.name, username: U.username, image: U.image })
      .from(RS)
      .innerJoin(U, eq(U.id, RS.userId))
      .where(and(eq(RS.eventId, id), eq(U.isBanned, false)))
      .orderBy(desc(RS.createdAt))
      .limit(12),
  ]);
  const now = new Date();
  return {
    ...event,
    threadId: threads.find((t) => !t.stageId)?.id || null,
    stages: stages.map((s) => ({
      ...s,
      threadId: threads.find((t) => t.stageId === s.id)?.id || null,
      open: new Date(s.opensAt) <= now,
    })),
    people,
  };
}

// ───────────────────────────── RSVPs ─────────────────────────────

export async function setRsvp(user, eventId, on) {
  mustBeMember(user);
  const [e] = await db
    .select()
    .from(E)
    .where(eq(E.id, String(eventId)))
    .limit(1);
  if (!e) fail('That event no longer exists.');
  await limit('join', user.id);
  if (on) {
    const status = statusOf(e);
    if (status === 'cancelled') fail('This event was cancelled.');
    if (status === 'ended') fail('This event has finished.');
    await db.insert(RS).values({ userId: user.id, eventId: e.id }).onConflictDoNothing();
  } else {
    await db.delete(RS).where(and(eq(RS.userId, user.id), eq(RS.eventId, e.id)));
  }
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(RS)
    .innerJoin(U, eq(U.id, RS.userId))
    .where(and(eq(RS.eventId, e.id), eq(U.isBanned, false)));
  return { going: Boolean(on), count: n };
}

// ───────────────────────────── Staff: create & edit ─────────────────────────────

const when = z.preprocess(
  (v) => (v === '' || v == null ? null : new Date(v)),
  z
    .date()
    .refine((d) => !Number.isNaN(d.getTime()), 'Enter a valid date and time.')
    .nullable(),
);

export const eventInput = z
  .object({
    name: z.string().trim().min(3, 'Give the event a name.').max(120),
    subtitle: z.string().trim().max(160).optional().default(''),
    description: z.string().trim().max(3000).optional().default(''),
    kind: z.enum(Object.keys(EVENT_KINDS)),
    startsAt: when.refine((d) => d, 'Pick when it starts.'),
    endsAt: when.optional(),
    titleId: z
      .string()
      .max(64)
      .optional()
      .nullable()
      .transform((v) => v || null),
    clubId: z
      .string()
      .max(64)
      .optional()
      .nullable()
      .transform((v) => v || null),
    stages: z
      .array(
        z.object({
          id: z.string().max(64).optional().nullable(),
          label: z.string().trim().min(1, 'Every stage needs a label.').max(120),
          opensAt: when.refine((d) => d, 'Every stage needs a date.'),
        }),
      )
      .max(12, 'Up to 12 stages.')
      .optional()
      .default([]),
  })
  .superRefine((v, ctx) => {
    if (v.endsAt && v.startsAt && v.endsAt <= v.startsAt)
      ctx.addIssue({ code: 'custom', message: 'The end must be after the start.', path: ['endsAt'] });
    if (v.endsAt && v.startsAt && v.endsAt - v.startsAt > 120 * 24 * HOURS)
      ctx.addIssue({ code: 'custom', message: 'Events can last up to 120 days.', path: ['endsAt'] });
    if (v.kind !== 'book-club' && v.stages.length)
      ctx.addIssue({ code: 'custom', message: 'Only book clubs have stages.', path: ['stages'] });
    const end = v.endsAt || (v.startsAt && new Date(v.startsAt.getTime() + 3 * HOURS));
    for (const s of v.stages)
      if (s.opensAt && end && (s.opensAt < v.startsAt || s.opensAt > end))
        ctx.addIssue({
          code: 'custom',
          message: `“${s.label}” must open between the event’s start and end.`,
          path: ['stages'],
        });
  });

async function checkLinks(v) {
  if (v.titleId) {
    const { byId } = await getCatalog();
    if (!byId.get(v.titleId)) fail('That title isn’t in the library.');
  }
  if (v.clubId) {
    const [c] = await db.select({ id: CL.id }).from(CL).where(eq(CL.id, v.clubId)).limit(1);
    if (!c) fail('That club no longer exists.');
  }
}

const threadHeading = (name, stage) => (stage ? `${name} · ${stage}` : name).slice(0, 160);

export async function createEvent(user, raw) {
  if (!isStaff(user)) fail('Only moderators and admins can create events.');
  const v = eventInput.parse(raw);
  await checkLinks(v);
  return db.transaction(async (tx) => {
    const [e] = await tx
      .insert(E)
      .values({
        name: v.name,
        subtitle: v.subtitle || null,
        description: v.description || null,
        kind: v.kind,
        startsAt: v.startsAt,
        endsAt: v.endsAt || null,
        titleId: v.titleId,
        communityId: v.clubId,
        createdById: user.id,
      })
      .returning();
    await tx.insert(P).values({
      authorId: user.id,
      heading: threadHeading(v.name),
      tag: 'Discussion',
      eventId: e.id,
    });
    for (const [i, s] of v.stages.entries()) await addStage(tx, user, e, s, i);
    return e;
  });
}

async function addStage(tx, user, e, s, position) {
  const [st] = await tx
    .insert(ST)
    .values({ eventId: e.id, label: s.label, opensAt: s.opensAt, position })
    .returning();
  await tx.insert(P).values({
    authorId: user.id,
    heading: threadHeading(e.name, s.label),
    tag: 'Discussion',
    spoiler: true,
    eventId: e.id,
    eventStageId: st.id,
  });
}

/** Edits an event. Stages kept by id keep their discussions; removed stages lose theirs. */
export async function updateEvent(user, id, raw) {
  if (!isStaff(user)) fail('Only moderators and admins can edit events.');
  const v = eventInput.parse(raw);
  await checkLinks(v);
  return db.transaction(async (tx) => {
    const [e] = await tx
      .update(E)
      .set({
        name: v.name,
        subtitle: v.subtitle || null,
        description: v.description || null,
        kind: v.kind,
        startsAt: v.startsAt,
        endsAt: v.endsAt || null,
        titleId: v.titleId,
        communityId: v.clubId,
      })
      .where(eq(E.id, String(id)))
      .returning();
    if (!e) fail('That event no longer exists.');
    await tx
      .update(P)
      .set({ heading: threadHeading(e.name) })
      .where(and(eq(P.eventId, e.id), sql`${P.eventStageId} is null`));
    const existing = await tx.select().from(ST).where(eq(ST.eventId, e.id));
    const keep = new Set(v.stages.map((s) => s.id).filter(Boolean));
    for (const old of existing) if (!keep.has(old.id)) await tx.delete(ST).where(eq(ST.id, old.id));
    for (const [i, s] of v.stages.entries()) {
      const old = s.id && existing.find((x) => x.id === s.id);
      if (old) {
        await tx.update(ST).set({ label: s.label, opensAt: s.opensAt, position: i }).where(eq(ST.id, old.id));
        await tx
          .update(P)
          .set({ heading: threadHeading(e.name, s.label) })
          .where(eq(P.eventStageId, old.id));
      } else await addStage(tx, user, e, s, i);
    }
    // A new start time deserves a new reminder.
    await tx.update(RS).set({ remindedAt: null }).where(eq(RS.eventId, e.id));
    return e;
  });
}

// ───────────── Host controls (moderators and admins) ─────────────

async function staffEvent(user, id) {
  if (!isStaff(user)) fail('Only moderators and admins can do that.');
  const [e] = await db
    .select()
    .from(E)
    .where(eq(E.id, String(id)))
    .limit(1);
  if (!e) fail('That event no longer exists.');
  return e;
}

const MIN = 60_000;

/**
 * Runs one host control on an event:
 *   start   – starts an upcoming event now (people who are going get their reminder straight away)
 *   end     – ends a live event now
 *   extend  – adds `minutes` (15–720) to a live event; on an ended event, reopens it for that long
 *   lock / unlock – closes or reopens the discussion (staff can still post when it's closed)
 */
export async function hostControl(user, id, action, minutes = 60) {
  const e = await staffEvent(user, id);
  const now = new Date();
  const status = statusOf(e, now);
  if (status === 'cancelled' && action !== 'lock' && action !== 'unlock')
    fail('This event is cancelled. Restore it first.');
  let set;
  switch (action) {
    case 'start': {
      if (status !== 'upcoming') fail('This event has already started.');
      // Keep its length (or its end, if that's still ahead).
      const length = endOf(e) - new Date(e.startsAt);
      set = {
        startsAt: now,
        endsAt: e.endsAt && new Date(e.endsAt) > now ? e.endsAt : new Date(now.getTime() + length),
      };
      // Parts that were due to open when the event started open now; later parts keep their dates.
      await db
        .update(ST)
        .set({ opensAt: now })
        .where(and(eq(ST.eventId, e.id), lte(ST.opensAt, new Date(e.startsAt))));
      await db.update(RS).set({ remindedAt: null }).where(eq(RS.eventId, e.id));
      break;
    }
    case 'end':
      if (status !== 'live')
        fail(
          status === 'upcoming'
            ? 'This event hasn’t started yet. Cancel it instead.'
            : 'This event has already ended.',
        );
      set = { endsAt: now };
      break;
    case 'extend': {
      const m = Math.round(Number(minutes));
      if (!(m >= 15 && m <= 720)) fail('Extend by between 15 minutes and 12 hours.');
      if (status === 'upcoming') fail('This event hasn’t started yet. Edit its times instead.');
      const from = status === 'ended' ? now : endOf(e);
      set = { endsAt: new Date(from.getTime() + m * MIN) };
      break;
    }
    case 'lock':
    case 'unlock':
      set = { discussionLocked: action === 'lock' };
      break;
    default:
      fail('Unknown action.');
  }
  const [row] = await db.update(E).set(set).where(eq(E.id, e.id)).returning();
  return { status: statusOf(row), endsAt: row.endsAt, discussionLocked: row.discussionLocked };
}

/** Opens a book-club part now, ahead of its date. */
export async function openStageNow(user, stageId) {
  if (!isStaff(user)) fail('Only moderators and admins can do that.');
  const [st] = await db
    .update(ST)
    .set({ opensAt: new Date() })
    .where(and(eq(ST.id, String(stageId)), sql`${ST.opensAt} > now()`))
    .returning();
  if (!st) fail('That part is already open.');
  return st;
}

export async function setCancelled(user, id, cancelled) {
  if (!isStaff(user)) fail('Only moderators and admins can do that.');
  await db
    .update(E)
    .set({ isCancelled: Boolean(cancelled) })
    .where(eq(E.id, String(id)));
}

export async function deleteEvent(user, id) {
  if (!isStaff(user)) fail('Only moderators and admins can delete events.');
  // The event's threads (and their comments) go with it.
  await db.delete(E).where(eq(E.id, String(id)));
  await db.delete(schema.notifications).where(sql`${schema.notifications.data}->>'eventId' = ${String(id)}`);
}

/** For the admin list: every event, newest first. */
export async function allEvents() {
  const rows = await db
    .select(columns(null))
    .from(E)
    .leftJoin(CL, eq(CL.id, E.communityId))
    .orderBy(desc(E.startsAt))
    .limit(300);
  return decorate(rows);
}

/** The event a thread belongs to (for redirecting old post links to the event page). */
export async function eventForThread(postId) {
  const [p] = await db
    .select({ eventId: P.eventId, stageId: P.eventStageId })
    .from(P)
    .where(eq(P.id, String(postId)))
    .limit(1);
  return p?.eventId ? p : null;
}
