// Community (posts, comments, likes, saves, polls, clubs, follows, notifications, reports) against a
// real database. Skipped without DATABASE_URL.
import 'dotenv/config';
import { describe, it, expect, afterAll, beforeAll } from 'vitest';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('community in the database', async () => {
  const { db, pool, schema } = hasDb ? await import('@/lib/db') : {};
  const cm = hasDb ? await import('@/services/community') : {};
  const nt = hasDb ? await import('@/services/notifications') : {};
  const { eq, inArray, like } = await import('drizzle-orm');

  const stamp = Date.now().toString(36);
  const ids = [];
  let ana, ben, mod, title, title2, club;

  async function member(n, extra = {}) {
    const [u] = await db
      .insert(schema.users)
      .values({
        name: `Comm ${n}`,
        username: `c${stamp}${n}`,
        email: `c-${stamp}-${n}@example.com`,
        emailVerified: new Date(),
        ...extra,
      })
      .returning();
    ids.push(u.id);
    return u;
  }
  const err = async (p) => {
    try {
      await p;
    } catch (e) {
      return e.message || e.issues?.[0]?.message;
    }
    return null;
  };

  beforeAll(async () => {
    ana = await member('ana');
    ben = await member('ben');
    mod = await member('mod', { role: 'MODERATOR' });
    [title, title2] = await db.select().from(schema.titles).limit(2);
    [club] = await db.select().from(schema.communities).where(eq(schema.communities.slug, 'horror-nights'));
  });

  afterAll(async () => {
    await db.delete(schema.users).where(inArray(schema.users.id, ids));
    await db.delete(schema.authAttempts).where(like(schema.authAttempts.key, `c:%`));
    await pool?.end();
  });

  let post;
  it('creates a post with a club, a title and a poll, and joins the club', async () => {
    post = await cm.createPost(ana, {
      heading: 'Which ending was scarier?',
      body: 'Book or film?\r\n\r\n\r\n\r\n\r\nDiscuss.',
      tag: 'Book vs Screen',
      clubId: club.id,
      titleIds: [title.id, title2.id, title.id], // duplicates are dropped
      spoiler: true,
      poll: { options: ['The book', 'The film', ''] },
    });
    const full = await cm.getPost(post.id, ana);
    expect(full).toMatchObject({
      heading: 'Which ending was scarier?',
      body: 'Book or film?\n\n\nDiscuss.',
      tag: 'Book vs Screen',
      spoiler: true,
      club: { slug: 'horror-nights' },
    });
    expect(full.titles.map((t) => t.id)).toEqual([title.id, title2.id]);
    // Either linked title finds it
    for (const t of [title, title2])
      expect((await cm.listPosts({ viewer: ana, titleId: t.id })).posts.some((p) => p.id === post.id)).toBe(
        true,
      );
    expect(full.poll.options.map((o) => o.label)).toEqual(['The book', 'The film']);
    const clubs = await cm.listClubs(ana);
    const horror = clubs.find((c) => c.slug === 'horror-nights');
    expect(horror.joined).toBe(true);
    expect(horror.posts).toBeGreaterThanOrEqual(1);
    expect(horror.members).toBeGreaterThanOrEqual(1);
    expect(horror.description).toBeTruthy();
  });

  it('rejects bad posts with clear messages', async () => {
    expect(await err(cm.createPost(ana, { heading: 'Hi' }))).toMatch(/at least 3/);
    expect(await err(cm.createPost(ana, { heading: 'Fine title', tag: 'Spam' }))).toBeTruthy();
    expect(await err(cm.createPost(ana, { heading: 'Fine title', clubId: 'nope' }))).toMatch(/club/);
    expect(await err(cm.createPost(ana, { heading: 'Fine title', titleIds: ['nope'] }))).toMatch(/library/);
    expect(
      await err(cm.createPost(ana, { heading: 'Fine title', titleIds: ['a', 'b', 'c', 'd', 'e', 'f'] })),
    ).toMatch(/up to 5/);
    expect(await err(cm.createPost(ana, { heading: 'Fine title', poll: { options: ['a', 'A'] } }))).toMatch(
      /different/,
    );
    expect(await err(cm.createPost(null, { heading: 'Fine title' }))).toMatch(/sign in/);
    expect(await err(cm.createPost(ana, { heading: 'Fine title', authorId: ben.id }))).toBeTruthy(); // no extra fields
  });

  it('only lets authors edit, and authors or moderators delete', async () => {
    expect(await err(cm.updatePost(ben, post.id, { heading: 'Hijacked' }))).toMatch(/own posts/);
    expect(await err(cm.deletePost(ben, post.id))).toMatch(/own posts/);
    await cm.updatePost(ana, post.id, {
      heading: 'Which ending was scarier, really?',
      tag: 'Book vs Screen',
      clubId: club.id,
      titleIds: [title2.id],
    });
    const edited = await cm.getPost(post.id, ben);
    expect(edited.heading).toBe('Which ending was scarier, really?');
    expect(edited.titles.map((t) => t.id)).toEqual([title2.id]);
    expect((await cm.listPosts({ viewer: ana, titleId: title.id })).posts.some((p) => p.id === post.id)).toBe(
      false,
    );
    const extra = await cm.createPost(ben, { heading: 'Delete me please' });
    await cm.deletePost(mod, extra.id);
    expect(await cm.getPost(extra.id, mod)).toBeNull();
  });

  it('likes, saves and comments, with notifications to the right people', async () => {
    expect(await cm.setPostLike(ben, post.id, true)).toEqual({ liked: true, likes: 1 });
    expect(await cm.setPostLike(ben, post.id, true)).toEqual({ liked: true, likes: 1 }); // no double likes
    await cm.setSaved(ben, post.id, true);
    const c1 = await cm.addComment(ben, post.id, { body: 'The film, easily.' });
    const r1 = await cm.addComment(ana, post.id, { body: 'Hard disagree!', parentId: c1.id });
    // A reply to a reply stays in the same thread
    const r2 = await cm.addComment(ben, post.id, { body: 'Fight me.', parentId: r1.id });
    const thread = await cm.listComments(post.id, ana);
    expect(thread).toHaveLength(1);
    expect(thread[0].replies.map((r) => r.id)).toEqual([r1.id, r2.id]);

    const anaNotes = await nt.listNotifications(ana.id);
    expect(anaNotes.map((n) => n.type).sort()).toEqual(['comment', 'like_post', 'reply'].sort());
    expect(await nt.unreadCount(ana.id)).toBe(3);
    const benNotes = await nt.listNotifications(ben.id);
    expect(benNotes.map((n) => n.type)).toEqual(['reply']);
    expect(nt.describe(anaNotes.find((n) => n.type === 'like_post'))).toMatchObject({
      text: 'liked your post',
      href: `/community/p/${post.id}`,
    });

    // Unliking takes the notification back
    await cm.setPostLike(ben, post.id, false);
    expect((await nt.listNotifications(ana.id)).some((n) => n.type === 'like_post')).toBe(false);
    await nt.markAllRead(ana.id);
    expect(await nt.unreadCount(ana.id)).toBe(0);

    const saved = await cm.listPosts({ viewer: ben, tab: 'saved' });
    expect(saved.posts.map((p) => p.id)).toEqual([post.id]);
    expect(saved.posts[0]).toMatchObject({ saved: true, comments: 3 });
  });

  it('comment deletion is for authors and moderators, and takes replies with it', async () => {
    const [top] = await cm.listComments(post.id, ana);
    expect(await err(cm.deleteComment(ana, top.id))).toMatch(/own comments/);
    await cm.deleteComment(ben, top.id);
    expect(await cm.listComments(post.id, ana)).toHaveLength(0);
  });

  it('polls take one vote per person, which can be changed or withdrawn', async () => {
    const { poll } = await cm.getPost(post.id, ben);
    const [a, b] = poll.options;
    let p = await cm.votePoll(ben, poll.id, a.id);
    expect(p).toMatchObject({ total: 1, voted: a.id });
    p = await cm.votePoll(ben, poll.id, b.id);
    expect(p).toMatchObject({ total: 1, voted: b.id });
    p = await cm.votePoll(ana, poll.id, b.id);
    expect(p.options.find((o) => o.id === b.id).votes).toBe(2);
    p = await cm.votePoll(ben, poll.id, null);
    expect(p).toMatchObject({ total: 1, voted: null });
    const other = await cm.createPost(ana, { heading: 'Another poll', poll: { options: ['x', 'y'] } });
    const otherPoll = (await cm.getPost(other.id, ana)).poll;
    expect(await err(cm.votePoll(ben, poll.id, otherPoll.options[0].id))).toMatch(/isn’t part/);
  });

  it('follows feed the Following tab and notify the person followed', async () => {
    expect(await err(cm.setFollow(ana, ana.id, true))).toMatch(/yourself/);
    const r = await cm.setFollow(ben, ana.id, true);
    expect(r).toMatchObject({ following: true, followers: 1 });
    expect(await cm.isFollowing(ben.id, ana.id)).toBe(true);
    const feed = await cm.listPosts({ viewer: ben, tab: 'following' });
    expect(feed.posts.every((p) => p.author.id === ana.id || p.club)).toBe(true);
    expect(feed.posts.some((p) => p.id === post.id)).toBe(true);
    expect((await nt.listNotifications(ana.id)).some((n) => n.type === 'follow')).toBe(true);
    const followers = await cm.listPeople(ana.id, 'followers', ana);
    expect(followers.map((f) => f.username)).toEqual([ben.username]);
  });

  it('reports go to moderators; hidden posts vanish for everyone else', async () => {
    expect(await err(cm.report(ben, { type: 'post', id: post.id, reason: 'x' }))).toBeTruthy();
    await cm.report(ben, { type: 'post', id: post.id, reason: 'Spoilers without a warning' });
    await cm.report(ben, { type: 'post', id: post.id, reason: 'Again' }); // same open report isn't duplicated
    expect(await err(cm.listReports(ben))).toMatch(/moderators/);
    const open = (await cm.listReports(mod)).filter((r) => r.targetId === post.id);
    expect(open).toHaveLength(1);
    expect(open[0].target.heading).toMatch(/scarier/);

    expect(await err(cm.setHidden(ben, 'post', post.id, true))).toMatch(/moderators/);
    await cm.setHidden(mod, 'post', post.id, true);
    expect(await cm.getPost(post.id, ben)).toBeNull();
    expect(await cm.getPost(post.id, null)).toBeNull();
    expect((await cm.getPost(post.id, ana)).isHidden).toBe(true); // the author still sees it, marked hidden
    expect(await err(cm.setPostLike(ana, post.id, true))).toMatch(/hidden/);
    expect((await cm.listReports(mod)).some((r) => r.targetId === post.id)).toBe(false); // resolved
    await cm.setHidden(mod, 'post', post.id, false);
  });

  it('suspended members’ posts disappear from feeds', async () => {
    const bad = await member('bad');
    const p = await cm.createPost(bad, { heading: 'Buy followers now' });
    await db.update(schema.users).set({ isBanned: true }).where(eq(schema.users.id, bad.id));
    expect(await cm.getPost(p.id, ben)).toBeNull();
    expect(
      (await cm.listPosts({ viewer: ben, tab: 'latest', limit: 200 })).posts.some((x) => x.id === p.id),
    ).toBe(false);
    expect(await cm.getPost(p.id, mod)).not.toBeNull();
  });

  it('limits how fast one person can post', async () => {
    const fast = await member('fast');
    let error = null;
    for (let i = 0; i < 12 && !error; i++)
      error = await err(cm.createPost(fast, { heading: `Post number ${i}` }));
    expect(error).toMatch(/going a bit fast/);
  });

  it('trending, tag, club and author filters work', async () => {
    const t = await cm.listPosts({ viewer: ben, tab: 'trending' });
    expect(t.posts.length).toBeGreaterThan(0);
    const byTag = await cm.listPosts({ viewer: ben, tag: 'Book vs Screen' });
    expect(byTag.posts.every((p) => p.tag === 'Book vs Screen')).toBe(true);
    const inClub = await cm.listPosts({ viewer: ben, clubId: club.id });
    expect(inClub.posts.every((p) => p.club?.id === club.id)).toBe(true);
    const mine = await cm.listPosts({ viewer: ana, tab: 'mine' });
    expect(mine.posts.every((p) => p.author.id === ana.id)).toBe(true);
    expect((await cm.listPosts({ viewer: null, tab: 'mine' })).posts).toEqual([]);
    const top = await cm.topContributors(50);
    expect(top.some((u) => u.id === ana.id)).toBe(true);
  });
});
