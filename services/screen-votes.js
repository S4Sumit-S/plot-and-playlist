// Book vs Screen: which did it better? Anyone signed in can vote; the results also show how the vote
// splits among people who've logged both the book and the adaptation as finished.
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { CommunityError, limit, mustBeVerified } from './community';
import { getCatalog } from './catalog';

const V = schema.screenVotes;

/** Results for some pairs: Map(linkId → { book, screen, bothBook, bothScreen, mine, doneBoth }). */
export async function tallies(linkIds, viewerId = null) {
  const out = new Map();
  const ids = [...new Set(linkIds.filter(Boolean))];
  for (const id of ids)
    out.set(id, { book: 0, screen: 0, bothBook: 0, bothScreen: 0, mine: null, doneBoth: false });
  if (!ids.length) return out;
  const list = ids.join(',');
  const { rows } = await db.execute(sql`
    select v.link_id,
      count(*) filter (where v.side = 'BOOK')::int as book,
      count(*) filter (where v.side = 'SCREEN')::int as screen,
      count(*) filter (where v.side = 'BOOK' and x.done)::int as both_book,
      count(*) filter (where v.side = 'SCREEN' and x.done)::int as both_screen
    from screen_votes v
    join users u on u.id = v.user_id and u.is_banned = false
    join title_links l on l.id = v.link_id
    cross join lateral (select
      exists(select 1 from shelf_items a where a.user_id = v.user_id and a.title_id = l.source_id and a.status = 'FINISHED')
      and exists(select 1 from shelf_items b where b.user_id = v.user_id and b.title_id = l.adaptation_id and b.status = 'FINISHED')
      as done) x
    where v.link_id = any(string_to_array(${list}, ','))
    group by v.link_id`);
  for (const r of rows)
    Object.assign(out.get(r.link_id), {
      book: r.book,
      screen: r.screen,
      bothBook: r.both_book,
      bothScreen: r.both_screen,
    });
  if (viewerId) {
    const { rows: mine } = await db.execute(sql`
      select l.id, v.side,
        exists(select 1 from shelf_items a where a.user_id = ${viewerId} and a.title_id = l.source_id and a.status = 'FINISHED')
        and exists(select 1 from shelf_items b where b.user_id = ${viewerId} and b.title_id = l.adaptation_id and b.status = 'FINISHED')
        as done
      from title_links l left join screen_votes v on v.link_id = l.id and v.user_id = ${viewerId}
      where l.id = any(string_to_array(${list}, ','))`);
    for (const r of mine) Object.assign(out.get(r.id), { mine: r.side || null, doneBoth: r.done });
  }
  return out;
}

/** Pairs ready for the voting cards: [{ linkId, book, screen, tally }]. */
export async function matchups(pairs, viewerId = null) {
  const t = await tallies(
    pairs.map((p) => p[2]),
    viewerId,
  );
  return pairs.map(([book, screen, linkId]) => ({ linkId, book, screen, tally: t.get(linkId) }));
}

/** Casts, changes or (side = null) takes back a vote. Returns the pair's new results. */
export async function castVote(user, linkId, side) {
  mustBeVerified(user);
  if (side !== null && side !== 'BOOK' && side !== 'SCREEN')
    throw new CommunityError('Pick the book or the screen.');
  const id = String(linkId);
  const { pairs } = await getCatalog();
  if (!pairs.some((p) => p[2] === id)) throw new CommunityError('That matchup no longer exists.');
  await limit('react', user.id);
  if (side === null) await db.delete(V).where(and(eq(V.userId, user.id), eq(V.linkId, id)));
  else
    await db
      .insert(V)
      .values({ userId: user.id, linkId: id, side })
      .onConflictDoUpdate({ target: [V.userId, V.linkId], set: { side, createdAt: new Date() } });
  return (await tallies([id], user.id)).get(id);
}
