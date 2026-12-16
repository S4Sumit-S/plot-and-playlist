// Community: posts, comments, likes, saves, polls and clubs.
// Every function that changes something takes the signed-in user and checks what they may do;
// nothing here trusts the browser.
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { getCatalog } from './catalog';
import { notify, unnotify } from './notifications';
import { hit } from './rate-limit';
import { NEEDS_VERIFIED } from './email-verification';

const P = schema.posts;
const C = schema.comments;
const R = schema.reactions;
const B = schema.bookmarks;
const U = schema.users;
const CL = schema.communities;
const M = schema.communityMembers;
const F = schema.follows;
const PT = schema.postTitles;

export const TAGS = [
  'Discussion',
  'Review',
  'Recommendation',
  'Theory',
  'Question',
  'Book vs Screen',
  'News',
];
export const FEED_PAGE = 20;
export const MAX_TITLES = 5;

const isStaff = (user) => user?.role === 'ADMIN' || user?.role === 'MODERATOR';

/** A message we can show people as-is. Anything else becomes "Something went wrong". */
export class CommunityError extends Error {
  constructor(message) {
    super(message);
    this.expose = true;
  }
}
const fail = (message) => {
  throw new CommunityError(message);
};

// ───────────────────────────── Limits ─────────────────────────────
// Generous for real people, tight enough to stop floods. Tests can relax them.
const LIMITS = {
  post: [8, 60 * 60], // 8 posts an hour
  postDay: [25, 24 * 60 * 60],
  comment: [30, 10 * 60], // 30 comments per 10 minutes
  react: [200, 10 * 60], // likes, saves, votes, joins
  report: [20, 24 * 60 * 60],
  follow: [60, 60 * 60],
  join: [40, 60 * 60], // joining/leaving challenges, RSVPs
};
export async function limit(kind, userId) {
  const [max, windowSec] = LIMITS[kind];
  const scale = Number(process.env.COMMUNITY_LIMIT_SCALE || 1);
  const r = await hit(`c:${kind}:${userId}`, Math.ceil(max * scale), windowSec);
  if (!r.ok) {
    const mins = Math.max(1, Math.ceil(r.retryAfterSec / 60));
    fail(`You’re going a bit fast. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
  }
}

export function mustBeMember(user) {
  if (!user?.id) fail('Please sign in first.');
  if (user.isBanned) fail('Your account is suspended.');
}

/** Posting, commenting, voting and joining need a confirmed email (stops throwaway spam accounts). */
export function mustBeVerified(user) {
  mustBeMember(user);
  if (!user.emailVerified) fail(NEEDS_VERIFIED);
}

// ───────────────────────────── Validation ─────────────────────────────
const clean = (s) => s.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n');

export const postInput = z
  .object({
    heading: z
      .string()
      .trim()
      .min(3, 'Give your post a title (at least 3 characters).')
      .max(160, 'Keep the title under 160 characters.'),
    body: z
      .string()
      .trim()
      .max(5000, 'Keep the post under 5,000 characters.')
      .optional()
      .transform((v) => (v ? clean(v) : null)),
    tag: z.enum(TAGS).default('Discussion'),
    clubId: z
      .string()
      .max(64)
      .optional()
      .transform((v) => v || null),
    titleIds: z
      .array(z.string().min(1).max(64))
      .max(MAX_TITLES, `You can link up to ${MAX_TITLES} titles.`)
      .default([])
      .transform((ids) => [...new Set(ids)]),
    spoiler: z.boolean().default(false),
    poll: z
      .object({
        options: z
          .array(z.string().trim().max(80, 'Keep each poll option under 80 characters.'))
          .transform((o) => o.filter(Boolean))
          .refine((o) => o.length >= 2, 'A poll needs at least 2 options.')
          .refine((o) => o.length <= 6, 'A poll can have at most 6 options.')
          .refine(
            (o) => new Set(o.map((x) => x.toLowerCase())).size === o.length,
            'Poll options must be different.',
          ),
      })
      .optional()
      .nullable(),
  })
  .strict();

export const commentInput = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write something first.')
    .max(2000, 'Keep comments under 2,000 characters.')
    .transform(clean),
  parentId: z
    .string()
    .max(64)
    .optional()
    .nullable()
    .transform((v) => v || null),
});

export const reportInput = z.object({
  type: z.enum(['post', 'comment', 'user']),
  id: z.string().min(1).max(64),
  reason: z.string().trim().min(3, 'Tell us briefly what’s wrong.').max(500),
});

// ───────────────────────────── Reading ─────────────────────────────
const likeCount = sql`(select count(*)::int from reactions r where r.post_id = "posts"."id" and r.kind = 'like')`;
const commentCount = sql`(select count(*)::int from comments c join users cu on cu.id = c.author_id
  where c.post_id = "posts"."id" and c.is_hidden = false and cu.is_banned = false)`;

/** Which posts a viewer may see: hidden or suspended authors' posts only for staff (and the author). */
function visibleTo(viewer) {
  if (isStaff(viewer)) return undefined;
  const open = and(eq(P.isHidden, false), eq(U.isBanned, false));
  return viewer?.id ? or(open, eq(P.authorId, viewer.id)) : open;
}

const postColumns = (viewerId) => ({
  id: P.id,
  heading: P.heading,
  body: P.body,
  tag: P.tag,
  spoiler: P.spoiler,
  isHidden: P.isHidden,
  titleId: P.titleId,
  eventId: P.eventId,
  eventStageId: P.eventStageId,
  createdAt: P.createdAt,
  updatedAt: P.updatedAt,
  likes: likeCount,
  comments: commentCount,
  liked: viewerId
    ? sql`exists(select 1 from reactions r where r.post_id = "posts"."id" and r.user_id = ${viewerId} and r.kind = 'like')`
    : sql`false`,
  saved: viewerId
    ? sql`exists(select 1 from bookmarks b where b.post_id = "posts"."id" and b.user_id = ${viewerId})`
    : sql`false`,
  author: { id: U.id, name: U.name, username: U.username, image: U.image, role: U.role },
  club: { id: CL.id, slug: CL.slug, name: CL.name, icon: CL.icon, background: CL.background },
});

/** Adds the linked title and poll to post rows. */
async function decorate(rows, viewer) {
  if (!rows.length) return [];
  const { byId } = await getCatalog();
  const ids = rows.map((r) => r.id);
  const [polls, links] = await Promise.all([
    pollsFor(ids, viewer),
    db
      .select({ postId: PT.postId, titleId: PT.titleId })
      .from(PT)
      .where(inArray(PT.postId, ids))
      .orderBy(asc(PT.position)),
  ]);
  const titlesOf = new Map();
  for (const l of links) {
    const t = byId.get(l.titleId);
    if (!t) continue;
    if (!titlesOf.has(l.postId)) titlesOf.set(l.postId, []);
    titlesOf.get(l.postId).push({ id: t.id, slug: t.slug, title: t.title, type: t.type, year: t.year });
  }
  return rows.map((r) => {
    const { titleId, ...rest } = r;
    return {
      ...rest,
      club: r.club?.id ? r.club : null,
      titles: titlesOf.get(r.id) || [],
      poll: polls.get(r.id) || null,
      edited: r.updatedAt - r.createdAt > 60_000,
    };
  });
}

async function pollsFor(postIds, viewer) {
  const out = new Map();
  if (!postIds.length) return out;
  const rows = await db
    .select({
      pollId: schema.polls.id,
      postId: schema.polls.postId,
      optionId: schema.pollOptions.id,
      label: schema.pollOptions.label,
      votes: sql`(select count(*)::int from poll_votes v where v.option_id = "poll_options"."id")`,
      mine: viewer?.id
        ? sql`exists(select 1 from poll_votes v where v.option_id = "poll_options"."id" and v.user_id = ${viewer.id})`
        : sql`false`,
    })
    .from(schema.polls)
    .innerJoin(schema.pollOptions, eq(schema.pollOptions.pollId, schema.polls.id))
    .where(inArray(schema.polls.postId, postIds))
    .orderBy(asc(schema.pollOptions.position));
  for (const r of rows) {
    if (!out.has(r.postId)) out.set(r.postId, { id: r.pollId, options: [], total: 0, voted: null });
    const p = out.get(r.postId);
    p.options.push({ id: r.optionId, label: r.label, votes: r.votes });
    p.total += r.votes;
    if (r.mine) p.voted = r.optionId;
  }
  return out;
}

const base = (viewerId) =>
  db
    .select(postColumns(viewerId))
    .from(P)
    .innerJoin(U, eq(U.id, P.authorId))
    .leftJoin(CL, eq(CL.id, P.communityId));

/**
 * The community feed.
 * tab: trending | latest | following | saved | mine. Optional filters: clubId, tag, authorId, titleId.
 */
export async function listPosts({
  viewer = null,
  tab = 'latest',
  clubId,
  tag,
  authorId,
  titleId,
  limit = FEED_PAGE,
  offset = 0,
} = {}) {
  const vid = viewer?.id || null;
  // Event threads live on their event's page, not in feeds.
  const where = [visibleTo(viewer), isNull(P.eventId)];
  if (clubId) where.push(eq(P.communityId, clubId));
  if (tag && TAGS.includes(tag)) where.push(eq(P.tag, tag));
  if (authorId) where.push(eq(P.authorId, authorId));
  if (titleId)
    where.push(
      sql`exists(select 1 from post_titles pt where pt.post_id = "posts"."id" and pt.title_id = ${titleId})`,
    );
  if (tab === 'mine') where.push(vid ? eq(P.authorId, vid) : sql`false`);
  if (tab === 'saved')
    where.push(
      vid
        ? sql`exists(select 1 from bookmarks b where b.post_id = "posts"."id" and b.user_id = ${vid})`
        : sql`false`,
    );
  if (tab === 'following')
    where.push(
      vid
        ? or(
            sql`${P.authorId} in (select following_id from follows where follower_id = ${vid})`,
            sql`${P.communityId} in (select community_id from community_members where user_id = ${vid})`,
          )
        : sql`false`,
    );

  // Trending: likes and comments, fading with age (a day-old post needs ~3× the activity of a new one).
  const order =
    tab === 'trending'
      ? [
          desc(
            sql`(${likeCount} * 2 + ${commentCount} * 3 + 1) / power(extract(epoch from (now() - ${P.createdAt})) / 3600 + 2, 1.3)`,
          ),
          desc(P.createdAt),
        ]
      : tab === 'saved'
        ? [
            desc(
              sql`(select b.created_at from bookmarks b where b.post_id = "posts"."id" and b.user_id = ${vid})`,
            ),
          ]
        : [desc(P.createdAt)];

  const rows = await base(vid)
    .where(and(...where.filter(Boolean)))
    .orderBy(...order)
    .limit(Math.min(limit, 200) + 1)
    .offset(offset);
  const more = rows.length > limit;
  return { posts: await decorate(rows.slice(0, limit), viewer), more };
}

/** One post, or null if it doesn't exist or this viewer can't see it. */
export async function getPost(id, viewer = null) {
  if (typeof id !== 'string' || id.length > 64) return null;
  const rows = await base(viewer?.id || null)
    .where(and(eq(P.id, id), visibleTo(viewer)))
    .limit(1);
  return (await decorate(rows, viewer))[0] || null;
}

/** Comments on a post, as top-level comments with their replies. */
export async function listComments(postId, viewer = null) {
  const vid = viewer?.id || null;
  const staff = isStaff(viewer);
  const rows = await db
    .select({
      id: C.id,
      parentId: C.parentId,
      body: C.body,
      isHidden: C.isHidden,
      createdAt: C.createdAt,
      likes: sql`(select count(*)::int from reactions r where r.comment_id = "comments"."id" and r.kind = 'like')`,
      liked: vid
        ? sql`exists(select 1 from reactions r where r.comment_id = "comments"."id" and r.user_id = ${vid} and r.kind = 'like')`
        : sql`false`,
      author: { id: U.id, name: U.name, username: U.username, image: U.image, role: U.role },
    })
    .from(C)
    .innerJoin(U, eq(U.id, C.authorId))
    .where(
      and(
        eq(C.postId, postId),
        staff
          ? undefined
          : or(and(eq(C.isHidden, false), eq(U.isBanned, false)), vid ? eq(C.authorId, vid) : sql`false`),
      ),
    )
    .orderBy(asc(C.createdAt))
    .limit(1000);
  const top = rows.filter((c) => !c.parentId).map((c) => ({ ...c, replies: [] }));
  const byId = new Map(top.map((c) => [c.id, c]));
  for (const c of rows) if (c.parentId) byId.get(c.parentId)?.replies.push(c);
  return top;
}

// ───────────────────────────── Posting ─────────────────────────────
async function checkLinks({ clubId, titleIds }) {
  if (clubId) {
    const [club] = await db.select({ id: CL.id }).from(CL).where(eq(CL.id, clubId)).limit(1);
    if (!club) fail('That club doesn’t exist.');
  }
  if (titleIds.length) {
    const { byId } = await getCatalog();
    if (titleIds.some((id) => !byId.has(id))) fail('One of those titles isn’t in the library.');
  }
}

/** Saves which titles a post is linked to, in order (replacing any earlier links). */
async function saveTitles(tx, postId, titleIds) {
  await tx.delete(PT).where(eq(PT.postId, postId));
  if (titleIds.length)
    await tx.insert(PT).values(titleIds.map((titleId, position) => ({ postId, titleId, position })));
}

export async function createPost(user, raw) {
  mustBeVerified(user);
  const input = postInput.parse(raw);
  await checkLinks(input);
  await limit('post', user.id);
  await limit('postDay', user.id);
  return db.transaction(async (tx) => {
    const [post] = await tx
      .insert(P)
      .values({
        authorId: user.id,
        heading: input.heading,
        body: input.body,
        tag: input.tag,
        communityId: input.clubId,
        titleId: input.titleIds[0] || null,
        spoiler: input.spoiler,
      })
      .returning({ id: P.id });
    await saveTitles(tx, post.id, input.titleIds);
    if (input.poll) {
      const [poll] = await tx
        .insert(schema.polls)
        .values({ postId: post.id, question: input.heading })
        .returning({ id: schema.polls.id });
      await tx
        .insert(schema.pollOptions)
        .values(input.poll.options.map((label, position) => ({ pollId: poll.id, label, position })));
    }
    // Posting in a club makes you a member of it.
    if (input.clubId)
      await tx.insert(M).values({ userId: user.id, communityId: input.clubId }).onConflictDoNothing();
    return post;
  });
}

async function ownPost(user, id) {
  const [post] = await db
    .select({ id: P.id, authorId: P.authorId, eventId: P.eventId })
    .from(P)
    .where(eq(P.id, String(id)))
    .limit(1);
  if (!post) fail('That post no longer exists.');
  // Event threads are managed with their event (Admin → Events), not as posts.
  if (post.eventId) fail('This is an event’s discussion. Edit or delete the event instead.');
  return post;
}

/** Authors edit their own posts (a poll can't be changed once it exists). */
export async function updatePost(user, id, raw) {
  mustBeMember(user);
  const post = await ownPost(user, id);
  if (post.authorId !== user.id) fail('You can only edit your own posts.');
  const input = postInput.omit({ poll: true }).parse(raw);
  await checkLinks(input);
  await limit('post', user.id);
  await db.transaction(async (tx) => {
    await tx
      .update(P)
      .set({
        heading: input.heading,
        body: input.body,
        tag: input.tag,
        communityId: input.clubId,
        titleId: input.titleIds[0] || null,
        spoiler: input.spoiler,
        updatedAt: new Date(),
      })
      .where(eq(P.id, post.id));
    await saveTitles(tx, post.id, input.titleIds);
  });
  return { id: post.id };
}

/** Authors delete their own posts; moderators and admins can delete any. */
export async function deletePost(user, id) {
  mustBeMember(user);
  const post = await ownPost(user, id);
  if (post.authorId !== user.id && !isStaff(user)) fail('You can only delete your own posts.');
  await db.delete(P).where(eq(P.id, post.id));
  await db.delete(schema.notifications).where(sql`${schema.notifications.data}->>'postId' = ${post.id}`);
}

/** The post a viewer is acting on, if they can see it and it's open for activity. */
async function openPost(user, postId) {
  const post = await getPost(String(postId), user);
  if (!post) fail('That post no longer exists.');
  if (post.isHidden && !isStaff(user)) fail('This post has been hidden by the moderators.');
  if (post.eventId) {
    const { rows } = await db.execute(sql`
      select e.is_cancelled as cancelled, e.discussion_locked as locked, s.opens_at as opens
      from events e left join event_stages s on s.id = ${post.eventStageId}
      where e.id = ${post.eventId}`);
    if (rows[0]?.cancelled) fail('This event was cancelled.');
    if (rows[0]?.locked && !isStaff(user)) fail('The host has closed this discussion.');
    if (rows[0]?.opens && new Date(rows[0].opens) > new Date() && !isStaff(user))
      fail('This part of the discussion hasn’t opened yet.');
  }
  return post;
}

export async function addComment(user, postId, raw) {
  mustBeVerified(user);
  const input = commentInput.parse(raw);
  const post = await openPost(user, postId);
  let parent = null;
  if (input.parentId) {
    [parent] = await db
      .select({ id: C.id, parentId: C.parentId, authorId: C.authorId, postId: C.postId })
      .from(C)
      .where(eq(C.id, input.parentId))
      .limit(1);
    if (!parent || parent.postId !== post.id) fail('That comment no longer exists.');
  }
  await limit('comment', user.id);
  // Replies are one level deep: a reply to a reply joins the same thread.
  const parentId = parent ? parent.parentId || parent.id : null;
  const [comment] = await db
    .insert(C)
    .values({ postId: post.id, authorId: user.id, body: input.body, parentId })
    .returning({ id: C.id });
  const data = { postId: post.id, commentId: comment.id, heading: post.heading };
  if (parent) await notify(parent.authorId, user.id, 'reply', data);
  if (!parent || parent.authorId !== post.author.id) await notify(post.author.id, user.id, 'comment', data);
  return comment;
}

export async function deleteComment(user, commentId) {
  mustBeMember(user);
  const [c] = await db
    .select({ id: C.id, authorId: C.authorId })
    .from(C)
    .where(eq(C.id, String(commentId)))
    .limit(1);
  if (!c) fail('That comment no longer exists.');
  if (c.authorId !== user.id && !isStaff(user)) fail('You can only delete your own comments.');
  // Replies go with it.
  await db.delete(C).where(or(eq(C.id, c.id), eq(C.parentId, c.id)));
  await db.delete(schema.notifications).where(sql`${schema.notifications.data}->>'commentId' = ${c.id}`);
}

// ───────────────────────────── Likes, saves, polls ─────────────────────────────
export async function setPostLike(user, postId, on) {
  mustBeMember(user);
  const post = await openPost(user, postId);
  await limit('react', user.id);
  if (on) {
    const added = await db
      .insert(R)
      .values({ userId: user.id, postId: post.id, kind: 'like' })
      .onConflictDoNothing()
      .returning({ id: R.id });
    if (added.length)
      await notify(post.author.id, user.id, 'like_post', { postId: post.id, heading: post.heading });
  } else {
    await db.delete(R).where(and(eq(R.userId, user.id), eq(R.postId, post.id), eq(R.kind, 'like')));
    await unnotify(post.author.id, user.id, 'like_post', { postId: post.id });
  }
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(R)
    .where(and(eq(R.postId, post.id), eq(R.kind, 'like')));
  return { liked: Boolean(on), likes: n };
}

export async function setCommentLike(user, commentId, on) {
  mustBeMember(user);
  const [c] = await db
    .select({ id: C.id, postId: C.postId, authorId: C.authorId, isHidden: C.isHidden })
    .from(C)
    .where(eq(C.id, String(commentId)))
    .limit(1);
  if (!c || (c.isHidden && !isStaff(user))) fail('That comment no longer exists.');
  const post = await openPost(user, c.postId);
  await limit('react', user.id);
  if (on) {
    const added = await db
      .insert(R)
      .values({ userId: user.id, commentId: c.id, kind: 'like' })
      .onConflictDoNothing()
      .returning({ id: R.id });
    if (added.length)
      await notify(c.authorId, user.id, 'like_comment', {
        postId: post.id,
        commentId: c.id,
        heading: post.heading,
      });
  } else {
    await db.delete(R).where(and(eq(R.userId, user.id), eq(R.commentId, c.id), eq(R.kind, 'like')));
    await unnotify(c.authorId, user.id, 'like_comment', { commentId: c.id });
  }
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(R)
    .where(and(eq(R.commentId, c.id), eq(R.kind, 'like')));
  return { liked: Boolean(on), likes: n };
}

export async function setSaved(user, postId, on) {
  mustBeMember(user);
  const post = await openPost(user, postId);
  await limit('react', user.id);
  if (on) await db.insert(B).values({ userId: user.id, postId: post.id }).onConflictDoNothing();
  else await db.delete(B).where(and(eq(B.userId, user.id), eq(B.postId, post.id)));
  return { saved: Boolean(on) };
}

/** Votes (or changes a vote) in a poll. optionId null takes the vote back. */
export async function votePoll(user, pollId, optionId) {
  mustBeVerified(user);
  const [poll] = await db
    .select({ id: schema.polls.id, postId: schema.polls.postId, closesAt: schema.polls.closesAt })
    .from(schema.polls)
    .where(eq(schema.polls.id, String(pollId)))
    .limit(1);
  if (!poll) fail('That poll no longer exists.');
  await openPost(user, poll.postId);
  if (poll.closesAt && poll.closesAt < new Date()) fail('This poll has closed.');
  if (optionId) {
    const [opt] = await db
      .select({ id: schema.pollOptions.id })
      .from(schema.pollOptions)
      .where(and(eq(schema.pollOptions.id, String(optionId)), eq(schema.pollOptions.pollId, poll.id)))
      .limit(1);
    if (!opt) fail('That option isn’t part of this poll.');
  }
  await limit('react', user.id);
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.pollVotes)
      .where(and(eq(schema.pollVotes.userId, user.id), eq(schema.pollVotes.pollId, poll.id)));
    if (optionId) await tx.insert(schema.pollVotes).values({ userId: user.id, pollId: poll.id, optionId });
  });
  return (await pollsFor([poll.postId], user)).get(poll.postId);
}

// ───────────────────────────── Clubs ─────────────────────────────
// Spelled out in full: with no join, a bare "id" inside these would mean the inner table's id.
const memberCount = sql`(select count(*)::int from community_members m where m.community_id = "communities"."id")`;
const clubPostCount = sql`(select count(*)::int from posts p join users u on u.id = p.author_id
  where p.community_id = "communities"."id" and p.is_hidden = false and u.is_banned = false)`;

export async function listClubs(viewer = null) {
  return db
    .select({
      id: CL.id,
      slug: CL.slug,
      name: CL.name,
      description: CL.description,
      icon: CL.icon,
      background: CL.background,
      members: memberCount,
      posts: clubPostCount,
      joined: viewer?.id
        ? sql`exists(select 1 from community_members m where m.community_id = "communities"."id" and m.user_id = ${viewer.id})`
        : sql`false`,
    })
    .from(CL)
    .orderBy(desc(memberCount), asc(CL.name));
}

export async function getClub(slug, viewer = null) {
  if (typeof slug !== 'string' || slug.length > 60) return null;
  const clubs = await listClubs(viewer);
  return clubs.find((c) => c.slug === slug) || null;
}

export async function setMembership(user, clubId, join) {
  mustBeMember(user);
  const [club] = await db
    .select({ id: CL.id })
    .from(CL)
    .where(eq(CL.id, String(clubId)))
    .limit(1);
  if (!club) fail('That club doesn’t exist.');
  await limit('react', user.id);
  if (join) await db.insert(M).values({ userId: user.id, communityId: club.id }).onConflictDoNothing();
  else await db.delete(M).where(and(eq(M.userId, user.id), eq(M.communityId, club.id)));
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(M)
    .where(eq(M.communityId, club.id));
  return { joined: Boolean(join), members: n };
}

// ───────────────────────────── Follows ─────────────────────────────
export async function setFollow(user, targetId, on) {
  mustBeMember(user);
  const [target] = await db
    .select({ id: U.id, isBanned: U.isBanned })
    .from(U)
    .where(eq(U.id, String(targetId)))
    .limit(1);
  if (!target || target.isBanned) fail('That member doesn’t exist.');
  if (target.id === user.id) fail('You can’t follow yourself.');
  await limit('follow', user.id);
  if (on) {
    const added = await db
      .insert(F)
      .values({ followerId: user.id, followingId: target.id })
      .onConflictDoNothing()
      .returning({ id: F.followerId });
    if (added.length) await notify(target.id, user.id, 'follow', {});
  } else {
    await db.delete(F).where(and(eq(F.followerId, user.id), eq(F.followingId, target.id)));
    await unnotify(target.id, user.id, 'follow', {});
  }
  const { followers } = await followCounts(target.id);
  return { following: Boolean(on), followers };
}

export async function followCounts(userId) {
  const [row] = await db
    .execute(
      sql`
    select
      (select count(*)::int from follows f join users u on u.id = f.follower_id
        where f.following_id = ${userId} and u.is_banned = false) as followers,
      (select count(*)::int from follows f join users u on u.id = f.following_id
        where f.follower_id = ${userId} and u.is_banned = false) as following,
      (select count(*)::int from posts p where p.author_id = ${userId} and p.is_hidden = false) as posts`,
    )
    .then((r) => r.rows);
  return row;
}

export async function isFollowing(viewerId, userId) {
  if (!viewerId) return false;
  const rows = await db
    .select({ x: F.followerId })
    .from(F)
    .where(and(eq(F.followerId, viewerId), eq(F.followingId, userId)))
    .limit(1);
  return rows.length > 0;
}

/** Followers or following of a member, newest first, with whether the viewer follows each. */
export async function listPeople(userId, which, viewer = null, limit = 200) {
  const mine = which === 'followers' ? F.followingId : F.followerId;
  const other = which === 'followers' ? F.followerId : F.followingId;
  return db
    .select({
      id: U.id,
      name: U.name,
      username: U.username,
      image: U.image,
      bio: U.bio,
      followed: viewer?.id
        ? sql`exists(select 1 from follows x where x.follower_id = ${viewer.id} and x.following_id = "users"."id")`
        : sql`false`,
    })
    .from(F)
    .innerJoin(U, eq(U.id, other))
    .where(and(eq(mine, userId), eq(U.isBanned, false)))
    .orderBy(desc(F.createdAt))
    .limit(limit);
}

/** Active members the viewer doesn't follow yet. */
export async function whoToFollow(viewer, n = 4) {
  const vid = viewer?.id || '';
  const { rows } = await db.execute(sql`
    select u.id, u.name, u.username, u.image, count(p.id)::int as posts
    from users u join posts p on p.author_id = u.id and p.is_hidden = false and p.event_id is null
    where u.is_banned = false and u.id <> ${vid}
      and u.id not in (select following_id from follows where follower_id = ${vid})
      and p.created_at > now() - interval '60 days'
    group by u.id order by posts desc, max(p.created_at) desc limit ${n}`);
  return rows;
}

/** Most active members in the last 30 days: posts 5 points, comments 2, likes received 1. */
export async function topContributors(n = 5) {
  const { rows } = await db.execute(sql`
    with pts as (
      select author_id as uid, 5 as pts from posts where created_at > now() - interval '30 days' and is_hidden = false and event_id is null
      union all
      select author_id, 2 from comments where created_at > now() - interval '30 days' and is_hidden = false
      union all
      select p.author_id, 1 from reactions r join posts p on p.id = r.post_id
        where r.created_at > now() - interval '30 days' and r.user_id <> p.author_id
      union all
      select c.author_id, 1 from reactions r join comments c on c.id = r.comment_id
        where r.created_at > now() - interval '30 days' and r.user_id <> c.author_id
    )
    select u.id, u.name, u.username, u.image, sum(pts.pts)::int as points
    from pts join users u on u.id = pts.uid
    where u.is_banned = false
    group by u.id order by points desc limit ${n}`);
  return rows;
}

// ───────────────────────────── Reports & moderation ─────────────────────────────
export async function report(user, raw) {
  mustBeMember(user);
  const input = reportInput.parse(raw);
  const table = { post: P, comment: C, user: U }[input.type];
  const [target] = await db.select({ id: table.id }).from(table).where(eq(table.id, input.id)).limit(1);
  if (!target) fail('That no longer exists.');
  if (input.type === 'user' && input.id === user.id) fail('You can’t report yourself.');
  const Rp = schema.reports;
  const [already] = await db
    .select({ id: Rp.id })
    .from(Rp)
    .where(
      and(
        eq(Rp.reporterId, user.id),
        eq(Rp.targetType, input.type),
        eq(Rp.targetId, input.id),
        eq(Rp.status, 'OPEN'),
      ),
    )
    .limit(1);
  if (already) return { ok: true };
  await limit('report', user.id);
  await db
    .insert(Rp)
    .values({ reporterId: user.id, targetType: input.type, targetId: input.id, reason: input.reason });
  return { ok: true };
}

function mustBeStaff(user) {
  if (!isStaff(user)) fail('Only moderators can do that.');
}

/** Open (or resolved) reports with a preview of what was reported. */
export async function listReports(user, status = 'OPEN') {
  mustBeStaff(user);
  const Rp = schema.reports;
  const reporter = schema.users;
  const rows = await db
    .select({
      id: Rp.id,
      targetType: Rp.targetType,
      targetId: Rp.targetId,
      reason: Rp.reason,
      status: Rp.status,
      createdAt: Rp.createdAt,
      reporter: { username: reporter.username, name: reporter.name },
    })
    .from(Rp)
    .innerJoin(reporter, eq(reporter.id, Rp.reporterId))
    .where(and(eq(Rp.status, status), inArray(Rp.targetType, ['post', 'comment', 'user'])))
    .orderBy(status === 'OPEN' ? asc(Rp.createdAt) : desc(Rp.resolvedAt))
    .limit(200);
  const ids = (t) => rows.filter((r) => r.targetType === t).map((r) => r.targetId);
  const [posts, comments, users] = await Promise.all([
    ids('post').length
      ? db
          .select({ id: P.id, heading: P.heading, body: P.body, isHidden: P.isHidden, author: U.username })
          .from(P)
          .innerJoin(U, eq(U.id, P.authorId))
          .where(inArray(P.id, ids('post')))
      : [],
    ids('comment').length
      ? db
          .select({ id: C.id, body: C.body, isHidden: C.isHidden, postId: C.postId, author: U.username })
          .from(C)
          .innerJoin(U, eq(U.id, C.authorId))
          .where(inArray(C.id, ids('comment')))
      : [],
    ids('user').length
      ? db
          .select({ id: U.id, username: U.username, name: U.name, bio: U.bio, isBanned: U.isBanned })
          .from(U)
          .where(inArray(U.id, ids('user')))
      : [],
  ]);
  const found = new Map([...posts, ...comments, ...users].map((x) => [x.id, x]));
  return rows.map((r) => ({ ...r, target: found.get(r.targetId) || null }));
}

export async function setHidden(user, type, id, hidden) {
  mustBeStaff(user);
  const table = { post: P, comment: C }[type];
  if (!table) fail('Only posts and comments can be hidden.');
  const done = await db
    .update(table)
    .set({ isHidden: Boolean(hidden) })
    .where(eq(table.id, String(id)))
    .returning({ id: table.id });
  if (!done.length) fail('That no longer exists.');
  if (hidden) await resolveReportsFor(type, id, 'ACTIONED');
}

export async function resolveReport(user, reportId, status) {
  mustBeStaff(user);
  if (!['ACTIONED', 'DISMISSED'].includes(status)) fail('Unknown action.');
  await db
    .update(schema.reports)
    .set({ status, resolvedAt: new Date() })
    .where(and(eq(schema.reports.id, String(reportId)), eq(schema.reports.status, 'OPEN')));
}

async function resolveReportsFor(type, id, status) {
  await db
    .update(schema.reports)
    .set({ status, resolvedAt: new Date() })
    .where(
      and(
        eq(schema.reports.targetType, type),
        eq(schema.reports.targetId, String(id)),
        eq(schema.reports.status, 'OPEN'),
      ),
    );
}

export async function openReportCount() {
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(schema.reports)
    .where(eq(schema.reports.status, 'OPEN'));
  return n;
}
