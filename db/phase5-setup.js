// One-off setup for Phase 5 (safe to run again):
//   1. Gives every member the badges they've already earned (quietly, no notifications).
//   2. Adds a few starter events if there are none yet, hosted by @plotandplaylist.
//   npm run phase5:setup
import 'dotenv/config';
import pg from 'pg';
import { poolConfig } from './connection.js';
import { earnedSlugs, METRICS_SQL, AWARD_SQL, withContributions } from '../lib/badges.js';
import { MIN_REVIEW_CHARS } from '../lib/challenge-rules.js';

const pool = new pg.Pool(poolConfig());
const DAY = 86_400_000;

async function backfillBadges() {
  const { rows: users } = await pool.query('select id from users where is_banned = false');
  let given = 0;
  for (const u of users) {
    const { rows } = await pool.query(METRICS_SQL, [u.id, MIN_REVIEW_CHARS]);
    const slugs = earnedSlugs(withContributions(rows[0]));
    if (!slugs.length) continue;
    const { rows: fresh } = await pool.query(AWARD_SQL, [u.id, slugs.join(',')]);
    given += fresh.length;
  }
  console.log(`✔ Badges: checked ${users.length} member(s), gave out ${given} badge(s)`);
}

/** 8:30pm in India (3pm UTC), `days` from today. */
const at = (days, hourUtc = 15) => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d;
};

async function titleId(slug) {
  const { rows } = await pool.query('select id from titles where slug = $1', [slug]);
  return rows[0]?.id || null;
}

async function clubId(slug) {
  const { rows } = await pool.query('select id from communities where slug = $1', [slug]);
  return rows[0]?.id || null;
}

async function starterEvents() {
  const { rows: existing } = await pool.query('select count(*)::int as n from events');
  if (existing[0].n > 0) return console.log(`✔ Events: ${existing[0].n} already exist, none added`);
  const { rows: host } = await pool.query(`select id from users where username = 'plotandplaylist'`);
  if (!host[0])
    return console.log('• Events: skipped (the @plotandplaylist account is missing; run "npm run db:seed")');
  const hostId = host[0].id;

  const start = at(2);
  const events = [
    {
      name: 'Book Club: Project Hail Mary',
      subtitle: 'Four weeks, one lonely astronaut, and a lot of science',
      description:
        'Read along at your own pace with the schedule below. Each part opens its own discussion on its date, so nobody gets spoiled ahead of the group.',
      kind: 'book-club',
      startsAt: start,
      endsAt: new Date(start.getTime() + 28 * DAY),
      title: 'project-hail-mary',
      club: 'sci-fi-society',
      stages: [
        ['Chapters 1–7', 0],
        ['Chapters 8–15', 7],
        ['Chapters 16–23', 14],
        ['Chapter 24 to the end', 21],
      ],
    },
    {
      name: 'Watch-along: Interstellar',
      subtitle: 'Press play together and talk through it live',
      description:
        'Start the film at the time below wherever you watch it, and keep this page open to chat as it plays.',
      kind: 'watch-along',
      startsAt: at(5),
      endsAt: new Date(at(5).getTime() + 3.5 * 3_600_000),
      title: 'interstellar',
    },
    {
      name: 'Book vs Screen night: Dune',
      subtitle: 'Page or picture? Bring your strongest take',
      description:
        'Read the book, watched the films, or both? Come and settle it. Vote on the Book vs Screen page too.',
      kind: 'discussion',
      startsAt: at(9),
      endsAt: new Date(at(9).getTime() + 2 * 3_600_000),
      title: 'dune',
    },
  ];

  for (const e of events) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const { rows } = await client.query(
        `insert into events (id, name, subtitle, description, kind, starts_at, ends_at, title_id, community_id, created_by_id)
         values (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
        [
          e.name,
          e.subtitle,
          e.description,
          e.kind,
          e.startsAt,
          e.endsAt,
          await titleId(e.title),
          e.club ? await clubId(e.club) : null,
          hostId,
        ],
      );
      const id = rows[0].id;
      await client.query(
        `insert into posts (id, author_id, heading, tag, event_id) values (gen_random_uuid()::text, $1, $2, 'Discussion', $3)`,
        [hostId, e.name, id],
      );
      for (const [i, [label, offset]] of (e.stages || []).entries()) {
        const { rows: st } = await client.query(
          `insert into event_stages (id, event_id, position, label, opens_at) values (gen_random_uuid()::text, $1, $2, $3, $4) returning id`,
          [id, i, label, new Date(e.startsAt.getTime() + offset * DAY)],
        );
        await client.query(
          `insert into posts (id, author_id, heading, tag, spoiler, event_id, event_stage_id)
           values (gen_random_uuid()::text, $1, $2, 'Discussion', true, $3, $4)`,
          [hostId, `${e.name} · ${label}`, id, st[0].id],
        );
      }
      await client.query('commit');
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      client.release();
    }
  }
  console.log(`✔ Events: added ${events.length} starter events`);
}

try {
  await backfillBadges();
  await starterEvents();
} catch (e) {
  console.error('✖ Phase 5 setup failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
