// Challenges, events, Book vs Screen votes and badges against a real database. Skipped without DATABASE_URL.
import 'dotenv/config';
import { describe, it, expect, afterAll, beforeAll } from 'vitest';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('phase 5 in the database', async () => {
  const { db, pool, schema } = hasDb ? await import('@/lib/db') : {};
  const ch = hasDb ? await import('@/services/challenges') : {};
  const ev = hasDb ? await import('@/services/events') : {};
  const sv = hasDb ? await import('@/services/screen-votes') : {};
  const bd = hasDb ? await import('@/services/badges') : {};
  const nt = hasDb ? await import('@/services/notifications') : {};
  const cm = hasDb ? await import('@/services/community') : {};
  const lib = hasDb ? await import('@/services/library') : {};
  const cat = hasDb ? await import('@/services/catalog') : {};
  const { eq, inArray, like, and } = await import('drizzle-orm');

  const stamp = Date.now().toString(36);
  const ids = [];
  const challengeIds = [];
  const eventIds = [];
  let ana, ben, mod, books, pair;
  const DAY = 86_400_000;

  async function member(n, extra = {}) {
    const [u] = await db
      .insert(schema.users)
      .values({
        name: `P5 ${n}`,
        username: `p${stamp}${n}`,
        email: `p5-${stamp}-${n}@example.com`,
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
  const finish = (u, titleId, when) => lib.saveShelf(u.id, titleId, { status: 'FINISHED', finishedAt: when });

  beforeAll(async () => {
    ana = await member('ana');
    ben = await member('ben');
    mod = await member('mod', { role: 'MODERATOR' });
    books = await db.select().from(schema.titles).where(eq(schema.titles.type, 'BOOK')).limit(6);
    pair = (await cat.adaptationPairs())[0];
  });

  afterAll(async () => {
    if (eventIds.length) await db.delete(schema.events).where(inArray(schema.events.id, eventIds));
    if (challengeIds.length)
      await db.delete(schema.challenges).where(inArray(schema.challenges.id, challengeIds));
    await db.delete(schema.users).where(inArray(schema.users.id, ids));
    await db.delete(schema.authAttempts).where(like(schema.authAttempts.key, `c:%`));
    await pool?.end();
  });

  // ───────────── Challenges ─────────────
  let sprint;
  it('only staff can create challenges, and rules are checked', async () => {
    const input = {
      name: `Sprint ${stamp}`,
      kind: 'titles',
      goal: 4,
      unit: 'books',
      types: ['BOOK'],
      timing: 'personal',
      durationDays: 30,
      dailyCap: 3,
    };
    expect(await err(ch.createChallenge(ana, input))).toMatch(/moderators/);
    expect(await err(ch.createChallenge(mod, { ...input, durationDays: null }))).toMatch(/how many days/);
    sprint = await ch.createChallenge(mod, input);
    challengeIds.push(sprint.id);
    expect(sprint.slug).toMatch(/^sprint-/);
  });

  it('counts finished books inside the window, once each, with a daily cap', async () => {
    await ch.setJoined(ana, sprint.id, true);
    // Finished before joining: doesn't count (the window starts when you join)
    await finish(ana, books[0].id, new Date(Date.now() - 5 * DAY));
    // Four finished "today": only 3 count because of the daily cap
    const now = new Date();
    for (const b of books.slice(1, 5)) await finish(ana, b.id, now);
    const c = await ch.getChallenge(sprint.slug, ana);
    expect(c.joined).toBe(true);
    expect(c.progress).toBe(3);
    const items = await ch.countedItems(c, ana.id);
    expect(items.filter((i) => i.counts)).toHaveLength(3);
    expect(items.filter((i) => !i.counts)).toHaveLength(1);
  });

  it('completes the challenge (with a notification) once the goal is reached on another day', async () => {
    await finish(ana, books[5].id, new Date(Date.now() + 2 * 3_600_000 + 0)); // still counts: different hour, maybe same day
    // Make sure a different day is used for the 4th counted book
    await db
      .update(schema.shelfItems)
      .set({ finishedAt: new Date(Date.now() + DAY) })
      .where(and(eq(schema.shelfItems.userId, ana.id), eq(schema.shelfItems.titleId, books[5].id)));
    await ch.refreshMember(ana.id);
    const c = await ch.getChallenge(sprint.slug, ana);
    expect(c.progress).toBeGreaterThanOrEqual(4);
    expect(c.completedAt).toBeTruthy();
    const notes = await nt.listNotifications(ana.id);
    const done = notes.find((n) => n.type === 'challenge_done');
    expect(done).toBeTruthy();
    expect(done.actor).toBeNull();
    expect(nt.describe(done).href).toBe(`/community/challenges/${sprint.slug}`);
    const board = await ch.leaderboard(c);
    expect(board[0].user.id).toBe(ana.id);
  });

  it('a pairs challenge fills a square when both the book and its adaptation are finished', async () => {
    if (!pair) return;
    const bingo = await ch.createChallenge(mod, {
      name: `Bingo ${stamp}`,
      kind: 'pairs',
      goal: 9,
      unit: 'squares',
      timing: 'always',
    });
    challengeIds.push(bingo.id);
    await ch.setJoined(ben, bingo.id, true);
    await finish(ben, pair[0].id, new Date());
    expect((await ch.getChallenge(bingo.slug, ben)).progress).toBe(0);
    await finish(ben, pair[1].id, new Date());
    expect((await ch.getChallenge(bingo.slug, ben)).progress).toBe(1);
  });

  it("can't join an ended challenge, and leaving removes you", async () => {
    const old = await ch.createChallenge(mod, {
      name: `Old ${stamp}`,
      kind: 'titles',
      goal: 1,
      unit: 'books',
      timing: 'fixed',
      startsAt: new Date(Date.now() - 30 * DAY).toISOString(),
      endsAt: new Date(Date.now() - DAY).toISOString(),
    });
    challengeIds.push(old.id);
    expect(await err(ch.setJoined(ben, old.id, true))).toMatch(/ended/);
    await ch.setJoined(ana, sprint.id, false);
    expect((await ch.getChallenge(sprint.slug, ana)).joined).toBe(false);
  });

  // ───────────── Events ─────────────
  let club;
  it('staff create book clubs with stages; threads stay out of the feed', async () => {
    const start = new Date(Date.now() + 30 * 60_000); // in 30 minutes
    const input = {
      name: `Club read ${stamp}`,
      kind: 'book-club',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 14 * DAY).toISOString(),
      titleId: books[0].id,
      stages: [
        { label: 'Part one', opensAt: start.toISOString() },
        { label: 'Part two', opensAt: new Date(start.getTime() + 7 * DAY).toISOString() },
      ],
    };
    expect(await err(ev.createEvent(ana, input))).toMatch(/moderators/);
    expect(
      await err(
        ev.createEvent(mod, {
          ...input,
          stages: [{ label: 'Too late', opensAt: new Date(start.getTime() + 30 * DAY).toISOString() }],
        }),
      ),
    ).toMatch(/must open between/);
    club = await ev.createEvent(mod, input);
    eventIds.push(club.id);
    const e = await ev.getEvent(club.id, ana);
    expect(e.status).toBe('upcoming');
    expect(e.threadId).toBeTruthy();
    expect(e.stages).toHaveLength(2);
    expect(e.stages.every((s) => s.threadId && !s.open)).toBe(true);
    const feed = await cm.listPosts({ viewer: ana, tab: 'latest', limit: 200 });
    expect(feed.posts.some((p) => p.id === e.threadId)).toBe(false);
  });

  it('members can chat in the main thread, but not in a stage before it opens', async () => {
    const e = await ev.getEvent(club.id, ana);
    await cm.addComment(ana, e.threadId, { body: 'Who else is starting tonight?' });
    expect(await err(cm.addComment(ana, e.stages[1].threadId, { body: 'Spoilers!' }))).toMatch(
      /hasn’t opened/,
    );
    expect(await err(cm.updatePost(mod, e.threadId, { heading: 'Changed', tag: 'Discussion' }))).toMatch(
      /event’s discussion/,
    );
  });

  it('RSVPs count, and a reminder goes out once within the hour before it starts', async () => {
    const r = await ev.setRsvp(ana, club.id, true);
    expect(r).toEqual({ going: true, count: 1 });
    expect(await nt.sendEventReminders(ana.id)).toBe(1);
    expect(await nt.sendEventReminders(ana.id)).toBe(0);
    const note = (await nt.listNotifications(ana.id)).find((n) => n.type === 'event_reminder');
    expect(nt.describe(note).text).toMatch(/starts soon/);
    expect(nt.describe(note, new Date(Date.now() + DAY)).text).toMatch(/has started/);
    expect(await nt.unreadCount(ana.id)).toBeGreaterThan(0);
  });

  it('editing keeps stage discussions by id and removes dropped stages', async () => {
    const e = await ev.getEvent(club.id, mod);
    await ev.updateEvent(mod, club.id, {
      name: `Club read ${stamp} (new)`,
      kind: 'book-club',
      startsAt: new Date(e.startsAt).toISOString(),
      endsAt: new Date(e.endsAt).toISOString(),
      titleId: books[0].id,
      stages: [
        { id: e.stages[0].id, label: 'Chapters 1–5', opensAt: new Date(e.stages[0].opensAt).toISOString() },
      ],
    });
    const after = await ev.getEvent(club.id, mod);
    expect(after.stages).toHaveLength(1);
    expect(after.stages[0].threadId).toBe(e.stages[0].threadId);
    expect(after.stages[0].label).toBe('Chapters 1–5');
  });

  it('cancelled events refuse RSVPs and comments', async () => {
    await ev.setCancelled(mod, club.id, true);
    expect(await err(ev.setRsvp(ben, club.id, true))).toMatch(/cancelled/);
    const e = await ev.getEvent(club.id, ben);
    expect(await err(cm.addComment(ben, e.threadId, { body: 'hello?' }))).toMatch(/cancelled/);
    await ev.setCancelled(mod, club.id, false);
  });

  it('hosts can start early, close the chat, extend, end, reopen, and open a part early', async () => {
    const start = new Date(Date.now() + 2 * DAY);
    const e0 = await ev.createEvent(mod, {
      name: `Host ${stamp}`,
      kind: 'book-club',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 7 * DAY).toISOString(),
      stages: [
        { label: 'One', opensAt: start.toISOString() },
        { label: 'Two', opensAt: new Date(start.getTime() + 3 * DAY).toISOString() },
      ],
    });
    eventIds.push(e0.id);
    expect(await err(ev.hostControl(ana, e0.id, 'start'))).toMatch(/moderators/);
    expect(await err(ev.hostControl(mod, e0.id, 'end'))).toMatch(/hasn’t started/);

    // Start now: it's live, and part one (due at the start) opens; part two keeps its date
    expect((await ev.hostControl(mod, e0.id, 'start')).status).toBe('live');
    let e = await ev.getEvent(e0.id, mod);
    expect(e.stages[0].open).toBe(true);
    expect(e.stages[1].open).toBe(false);

    // Close the chat: members can't post, hosts can
    await ev.hostControl(mod, e0.id, 'lock');
    expect(await err(cm.addComment(ben, e.threadId, { body: 'can I?' }))).toMatch(/closed this discussion/);
    await cm.addComment(mod, e.threadId, { body: 'Hosts can still post.' });
    await ev.hostControl(mod, e0.id, 'unlock');
    await cm.addComment(ben, e.threadId, { body: 'Back open!' });

    // Open part two early
    await ev.openStageNow(mod, e.stages[1].id);
    expect(await err(ev.openStageNow(mod, e.stages[1].id))).toMatch(/already open/);
    e = await ev.getEvent(e0.id, mod);
    expect(e.stages[1].open).toBe(true);

    // Extend, end, then reopen
    const before = new Date(e.endsAt);
    await ev.hostControl(mod, e0.id, 'extend', 30);
    expect(new Date((await ev.getEvent(e0.id, mod)).endsAt) - before).toBe(30 * 60_000);
    expect(await err(ev.hostControl(mod, e0.id, 'extend', 5))).toMatch(/between 15 minutes/);
    expect((await ev.hostControl(mod, e0.id, 'end')).status).toBe('ended');
    expect(await err(ev.setRsvp(ben, e0.id, true))).toMatch(/finished/);
    expect((await ev.hostControl(mod, e0.id, 'extend', 60)).status).toBe('live');
  });

  // ───────────── Book vs Screen ─────────────
  it('votes are counted, changeable, and split by people who finished both', async () => {
    if (!pair) return;
    const linkId = pair[2];
    let t = await sv.castVote(ben, linkId, 'BOOK'); // ben finished both above
    expect(t.mine).toBe('BOOK');
    expect(t.doneBoth).toBe(true);
    const before = t.book;
    t = await sv.castVote(ana, linkId, 'SCREEN');
    expect(t.screen).toBeGreaterThanOrEqual(1);
    t = await sv.castVote(ben, linkId, 'SCREEN');
    expect(t.book).toBe(before - 1);
    expect(t.bothScreen).toBeGreaterThanOrEqual(1);
    t = await sv.castVote(ben, linkId, null);
    expect(t.mine).toBeNull();
    expect(await err(sv.castVote(ben, 'nope', 'BOOK'))).toMatch(/no longer exists/);
    expect(await err(sv.castVote(ben, linkId, 'BOTH'))).toMatch(/Pick/);
  });

  // ───────────── Badges ─────────────
  it('awards badges once, with a notification', async () => {
    const fresh = await bd.awardBadges(ana.id);
    const slugs = fresh.map((b) => b.slug);
    expect(slugs).toContain('first-chapter');
    expect(await bd.awardBadges(ana.id)).toEqual([]);
    const all = await bd.badgesFor(ana.id);
    expect(all.find((b) => b.slug === 'first-chapter').earnedAt).toBeTruthy();
    expect(all.find((b) => b.slug === 'bookworm').earnedAt).toBeNull();
    const note = (await nt.listNotifications(ana.id)).find((n) => n.type === 'badge');
    expect(nt.describe(note)).toMatchObject({ who: 'You', href: '/profile?tab=badges' });
  });
});
