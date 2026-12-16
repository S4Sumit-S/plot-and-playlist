// Challenges: members join, then progress is worked out from what they log (honour system, like Goodreads).
// Guards: only things logged inside the member's window count, each title counts once,
// and at most `dailyCap` things count on any one day (so nobody marks 50 books in a minute).
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { phaseOf, MIN_REVIEW_CHARS } from '@/lib/challenge-rules';
import { CommunityError, limit, mustBeMember } from './community';
import { notify } from './notifications';
import { NEEDS_VERIFIED } from './email-verification';

const CH = schema.challenges;
const CP = schema.challengeParticipants;

const fail = (m) => {
  throw new CommunityError(m);
};
const isStaff = (u) => u?.role === 'ADMIN' || u?.role === 'MODERATOR';

// ───────────────────────────── Working out progress ─────────────────────────────

/** The rows that could count, per kind: (user_id, key, at, ws). `key` makes each thing count once. */
function rawItems(c) {
  const inWindow = (col) => sql`(p.ws is null or ${col} >= p.ws) and (p.we is null or ${col} < p.we)`;
  const types = c.types?.length ? c.types.join(',') : null;
  switch (c.kind) {
    case 'pairs':
      return sql`
        select p.user_id, l.id as key, greatest(a.finished_at, b.finished_at) as at, p.ws
        from p
        join shelf_items a on a.user_id = p.user_id and a.status = 'FINISHED'
        join title_links l on l.source_id = a.title_id
        join shelf_items b on b.user_id = p.user_id and b.title_id = l.adaptation_id and b.status = 'FINISHED'
        where ${inWindow(sql`greatest(a.finished_at, b.finished_at)`)}`;
    case 'genres':
      return sql`
        select p.user_id, g.slug as key, s.finished_at as at, p.ws
        from p
        join shelf_items s on s.user_id = p.user_id and s.status = 'FINISHED'
        join titles t on t.id = s.title_id
        join title_genres tg on tg.title_id = s.title_id and tg.is_primary
        join genres g on g.id = tg.genre_id
        where ${inWindow(sql`s.finished_at`)}
          and (${types}::text is null or t.type::text = any(string_to_array(${types}::text, ',')))`;
    case 'reviews':
      return sql`
        select p.user_id, r.id as key, r.created_at as at, p.ws
        from p join reviews r on r.user_id = p.user_id
        where length(coalesce(r.body, '')) >= ${MIN_REVIEW_CHARS} and ${inWindow(sql`r.created_at`)}`;
    default:
      return sql`
        select p.user_id, s.title_id as key, s.finished_at as at, p.ws
        from p
        join shelf_items s on s.user_id = p.user_id and s.status = 'FINISHED'
        join titles t on t.id = s.title_id
        where ${inWindow(sql`s.finished_at`)}
          and (${types}::text is null or t.type::text = any(string_to_array(${types}::text, ',')))
          and (${c.genre ?? null}::text is null or exists (
            select 1 from title_genres tg join genres g on g.id = tg.genre_id
            where tg.title_id = t.id and g.slug = ${c.genre ?? null}::text))
          and (not ${Boolean(c.needsRating)}::boolean or exists (
            select 1 from reviews rv where rv.user_id = p.user_id and rv.title_id = t.id))`;
  }
}

/** Everything that counts for the given members (or every participant), with the daily cap applied. */
function counted(c, userId) {
  const dur = c.durationDays ?? null;
  return sql`
    with p as (
      select cp.user_id, cp.joined_at, cp.completed_at,
        coalesce(${c.startsAt ?? null}::timestamp,
                 case when ${dur}::int is not null then cp.joined_at end) as ws,
        coalesce(${c.endsAt ?? null}::timestamp,
                 case when ${dur}::int is not null then cp.joined_at + make_interval(days => ${dur}::int) end) as we
      from challenge_participants cp
      where cp.challenge_id = ${c.id} ${userId ? sql`and cp.user_id = ${userId}` : sql``}
    ),
    raw as (${rawItems(c)}),
    firsts as (
      select distinct on (user_id, key) user_id, key, at, ws from raw order by user_id, key, at nulls last
    ),
    ranked as (
      select *, row_number() over (partition by user_id, date_trunc('day', at) order by at) as rn from firsts
    ),
    counted as (
      select user_id, key, at, (ws is null or at is null or rn <= ${c.dailyCap ?? 3}) as counts from ranked
    )`;
}

/** Progress for every participant: [{ user_id, n }]. */
async function progressRows(c, userId = null) {
  const { rows } = await db.execute(sql`
    ${counted(c, userId)}
    select p.user_id, coalesce(x.n, 0)::int as n, p.joined_at, p.completed_at
    from p left join (
      select user_id, count(*) filter (where counts)::int as n from counted group by user_id
    ) x on x.user_id = p.user_id`);
  return rows;
}

/** What has counted for one member so far (newest first), and what the daily cap left out. */
export async function countedItems(c, userId) {
  const { rows } = await db.execute(sql`
    ${counted(c, userId)}
    select key, at, counts from counted order by at desc nulls last limit 200`);
  return rows.map((r) => ({ key: r.key, at: r.at ? new Date(r.at) : null, counts: r.counts }));
}

/** Saves progress and marks completion (with a notification) for one member. Returns their count. */
async function settle(c, row) {
  const n = row.n;
  const done = n >= c.goal;
  const newlyDone = done && !row.completed_at;
  await db
    .update(CP)
    .set({ progress: n, ...(newlyDone ? { completedAt: new Date() } : {}) })
    .where(and(eq(CP.userId, row.user_id), eq(CP.challengeId, c.id)));
  if (newlyDone)
    await notify(row.user_id, null, 'challenge_done', { slug: c.slug, name: c.name }).catch(() => {});
  return { n, newlyDone };
}

/**
 * Re-works out a member's progress in every challenge they're in that's still running.
 * Called after they log something, so completions are noticed straight away.
 */
export async function refreshMember(userId) {
  const rows = await db
    .select({ c: CH, completedAt: CP.completedAt })
    .from(CP)
    .innerJoin(CH, eq(CH.id, CP.challengeId))
    .where(and(eq(CP.userId, userId), sql`${CP.completedAt} is null`));
  let completed = 0;
  for (const { c } of rows) {
    if (phaseOf(c) === 'ended') continue;
    const [row] = await progressRows(c, userId);
    if (row) completed += (await settle(c, row)).newlyDone ? 1 : 0;
  }
  return completed;
}

// ───────────────────────────── Reading ─────────────────────────────

const participantCount = sql`(select count(*)::int from challenge_participants cp join users u on u.id = cp.user_id
  where cp.challenge_id = "challenges"."id" and u.is_banned = false)`;

/** All visible challenges (staff also see hidden ones), with the viewer's progress where they've joined. */
export async function listChallenges(viewer = null, { includeHidden = false } = {}) {
  const rows = await db
    .select({ c: CH, participants: participantCount })
    .from(CH)
    .where(includeHidden && isStaff(viewer) ? undefined : eq(CH.isHidden, false))
    .orderBy(asc(CH.position), asc(CH.name));
  const mine = viewer?.id
    ? new Map((await db.select().from(CP).where(eq(CP.userId, viewer.id))).map((p) => [p.challengeId, p]))
    : new Map();
  const out = [];
  for (const { c, participants } of rows) {
    const me = mine.get(c.id) || null;
    let progress = me?.progress ?? 0;
    if (me && phaseOf(c) !== 'ended' && !me.completedAt) {
      const [row] = await progressRows(c, viewer.id);
      if (row) progress = (await settle(c, row)).n;
    }
    out.push({
      ...c,
      phase: phaseOf(c),
      participants,
      joined: Boolean(me),
      joinedAt: me?.joinedAt ?? null,
      completedAt: me?.completedAt ?? null,
      progress,
    });
  }
  return out;
}

export async function getChallenge(slug, viewer = null) {
  if (typeof slug !== 'string' || slug.length > 60) return null;
  const all = await listChallenges(viewer, { includeHidden: true });
  return all.find((c) => c.slug === slug) || null;
}

/** Top participants: most progress, then who finished first. Suspended members are left out. */
export async function leaderboard(c, n = 10) {
  const rows = await progressRows(c);
  const ids = rows.map((r) => r.user_id);
  if (!ids.length) return [];
  const people = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      username: schema.users.username,
      image: schema.users.image,
      isBanned: schema.users.isBanned,
    })
    .from(schema.users)
    .where(sql`${schema.users.id} = any(string_to_array(${ids.join(',')}, ','))`);
  const byId = new Map(people.map((u) => [u.id, u]));
  return rows
    .map((r) => ({
      user: byId.get(r.user_id),
      n: Math.min(r.n, c.goal),
      raw: r.n,
      completedAt: r.completed_at,
    }))
    .filter((r) => r.user && !r.user.isBanned && r.user.username)
    .sort(
      (a, b) =>
        b.n - a.n ||
        (a.completedAt ? new Date(a.completedAt) : Infinity) -
          (b.completedAt ? new Date(b.completedAt) : Infinity),
    )
    .slice(0, n);
}

/** Challenges a member has joined, for their profile. */
export async function memberChallenges(userId) {
  return db
    .select({
      slug: CH.slug,
      name: CH.name,
      goal: CH.goal,
      unit: CH.unit,
      icon: CH.icon,
      background: CH.background,
      progress: CP.progress,
      completedAt: CP.completedAt,
    })
    .from(CP)
    .innerJoin(CH, eq(CH.id, CP.challengeId))
    .where(and(eq(CP.userId, userId), eq(CH.isHidden, false)))
    .orderBy(asc(CH.position));
}

// ───────────────────────────── Joining ─────────────────────────────

export async function setJoined(user, challengeId, join) {
  mustBeMember(user);
  const [c] = await db
    .select()
    .from(CH)
    .where(eq(CH.id, String(challengeId)))
    .limit(1);
  if (!c || (c.isHidden && !isStaff(user))) fail('That challenge no longer exists.');
  await limit('join', user.id);
  if (join) {
    if (!user.emailVerified) fail(NEEDS_VERIFIED);
    if (phaseOf(c) === 'ended') fail('This challenge has ended.');
    await db.insert(CP).values({ userId: user.id, challengeId: c.id }).onConflictDoNothing();
    const [row] = await progressRows(c, user.id);
    if (row) await settle(c, row);
  } else {
    await db.delete(CP).where(and(eq(CP.userId, user.id), eq(CP.challengeId, c.id)));
  }
  return { joined: Boolean(join), slug: c.slug };
}

// ───────────────────────────── Admin: create & edit ─────────────────────────────

const dateish = z.preprocess(
  (v) => (v === '' || v == null ? null : new Date(v)),
  z
    .date()
    .refine((d) => !Number.isNaN(d.getTime()), 'Enter a valid date.')
    .nullable(),
);

export const challengeInput = z
  .object({
    name: z.string().trim().min(3, 'Give it a name.').max(80),
    description: z.string().trim().max(400).optional().default(''),
    kind: z.enum(['titles', 'pairs', 'genres', 'reviews']),
    goal: z.coerce.number().int().min(1, 'The goal must be at least 1.').max(1000),
    unit: z.string().trim().min(1, 'Say what is counted, e.g. “books”.').max(20),
    types: z
      .array(z.enum(['BOOK', 'MOVIE', 'SERIES']))
      .max(3)
      .optional()
      .default([]),
    genre: z
      .string()
      .max(40)
      .optional()
      .nullable()
      .transform((v) => v || null),
    needsRating: z.boolean().optional().default(false),
    dailyCap: z.coerce.number().int().min(1).max(50).optional().default(3),
    timing: z.enum(['personal', 'fixed', 'always']),
    durationDays: z.coerce.number().int().min(1).max(366).optional().nullable(),
    startsAt: dateish.optional(),
    endsAt: dateish.optional(),
    icon: z
      .string()
      .regex(/^[a-z]{2,12}$/)
      .optional()
      .default('trophy'),
    background: z
      .string()
      .regex(/^linear-gradient\(110deg,#[0-9a-f]{6},#[0-9a-f]{6}\)$/i, 'Pick one of the colours.')
      .optional()
      .default('linear-gradient(110deg,#6b4fc8,#2a1a5a)'),
    isHidden: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.timing === 'personal' && !v.durationDays)
      ctx.addIssue({ code: 'custom', message: 'Say how many days members get.', path: ['durationDays'] });
    if (v.timing === 'fixed') {
      if (!v.startsAt || !v.endsAt)
        ctx.addIssue({ code: 'custom', message: 'Pick a start and an end date.', path: ['startsAt'] });
      else if (v.endsAt <= v.startsAt)
        ctx.addIssue({ code: 'custom', message: 'The end must be after the start.', path: ['endsAt'] });
    }
  });

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50) || 'challenge';

function toRow(v) {
  return {
    name: v.name,
    description: v.description || null,
    kind: v.kind,
    goal: v.goal,
    unit: v.unit,
    types: v.kind === 'pairs' || v.kind === 'reviews' || !v.types.length ? null : v.types,
    genre: v.kind === 'titles' ? v.genre : null,
    needsRating: v.kind === 'titles' ? v.needsRating : false,
    dailyCap: v.dailyCap,
    durationDays: v.timing === 'personal' ? v.durationDays : null,
    startsAt: v.timing === 'fixed' ? v.startsAt : null,
    endsAt: v.timing === 'fixed' ? v.endsAt : null,
    icon: v.icon,
    background: v.background,
    isHidden: v.isHidden,
  };
}

async function checkGenre(slug) {
  if (!slug) return;
  const [g] = await db
    .select({ id: schema.genres.id })
    .from(schema.genres)
    .where(eq(schema.genres.slug, slug));
  if (!g) fail('Unknown genre.');
}

export async function createChallenge(user, raw) {
  if (!isStaff(user)) fail('Only moderators and admins can do that.');
  const v = challengeInput.parse(raw);
  await checkGenre(v.kind === 'titles' ? v.genre : null);
  const base = slugify(v.name);
  let slug = base;
  for (let i = 2; ; i++) {
    const [taken] = await db.select({ id: CH.id }).from(CH).where(eq(CH.slug, slug)).limit(1);
    if (!taken) break;
    slug = `${base}-${i}`;
  }
  const [{ max }] = await db.select({ max: sql`coalesce(max(${CH.position}), 0)::int` }).from(CH);
  const [row] = await db
    .insert(CH)
    .values({ ...toRow(v), slug, position: max + 1 })
    .returning();
  return row;
}

export async function updateChallenge(user, id, raw) {
  if (!isStaff(user)) fail('Only moderators and admins can do that.');
  const v = challengeInput.parse(raw);
  await checkGenre(v.kind === 'titles' ? v.genre : null);
  const [row] = await db
    .update(CH)
    .set(toRow(v))
    .where(eq(CH.id, String(id)))
    .returning();
  if (!row) fail('That challenge no longer exists.');
  // Rules may have changed: completions are re-checked the next time each member is worked out.
  await db
    .update(CP)
    .set({ completedAt: null })
    .where(and(eq(CP.challengeId, row.id), sql`${CP.progress} < ${row.goal}`));
  return row;
}

export async function deleteChallenge(user, id) {
  if (!isStaff(user)) fail('Only moderators and admins can do that.');
  await db.delete(CH).where(eq(CH.id, String(id)));
}
