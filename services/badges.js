// Badges are earned automatically from what members do in the app. Once earned, a badge stays.
import { asc, eq, sql } from 'drizzle-orm';
import { db, pool, schema } from '@/lib/db';
import { earnedSlugs, METRICS_SQL, AWARD_SQL, withContributions } from '@/lib/badges';
import { MIN_REVIEW_CHARS as MIN_REVIEW } from '@/lib/challenge-rules';
import { notify } from './notifications';

const B = schema.badges;
const UB = schema.userBadges;

/** Every number a badge can depend on, for one member. */
export async function badgeMetrics(userId) {
  const { rows } = await pool.query(METRICS_SQL, [userId, MIN_REVIEW]);
  return withContributions(rows[0]);
}

/**
 * Gives a member any badges they've newly earned, with a notification for each.
 * Returns the newly earned badges. Never throws (badges must never break the action that triggered them).
 */
export async function awardBadges(userId, { quiet = false } = {}) {
  try {
    if (!userId) return [];
    const slugs = earnedSlugs(await badgeMetrics(userId));
    if (!slugs.length) return [];
    const { rows: fresh } = await pool.query(AWARD_SQL, [userId, slugs.join(',')]);
    if (!quiet) for (const b of fresh) await notify(userId, null, 'badge', { slug: b.slug, name: b.name });
    return fresh;
  } catch (e) {
    console.error('awardBadges failed', e);
    return [];
  }
}

/** All badges in display order, with whether (and when) this member earned each one. */
export async function badgesFor(userId) {
  const rows = await db
    .select({
      id: B.id,
      slug: B.slug,
      name: B.name,
      description: B.description,
      icon: B.icon,
      background: B.background,
      earnedAt: UB.earnedAt,
    })
    .from(B)
    .leftJoin(UB, sql`${UB.badgeId} = ${B.id} and ${UB.userId} = ${userId ?? ''}`)
    .orderBy(asc(B.position), asc(B.name));
  return rows;
}

export async function earnedCount(userId) {
  return db.$count(UB, eq(UB.userId, userId));
}
