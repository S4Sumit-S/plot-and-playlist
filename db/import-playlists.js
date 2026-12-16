// Puts the 21 starter playlists into the database as featured playlists by "The Plot & Playlist" curator
// account. Safe to re-run: existing starter playlists (and any edits made to them) are left alone.
import { eq, inArray } from 'drizzle-orm';
import * as schema from './schema.js';
import { readFileSync } from 'node:fs';

const starter = JSON.parse(readFileSync(new URL('../data/playlists.json', import.meta.url), 'utf8'));

export const CURATOR = { username: 'plotandplaylist', name: 'The Plot & Playlist' };

const DESCRIPTIONS = {
  p1: 'Warm, funny love stories for when you need a guaranteed smile.',
  p2: 'Page-turners best read with a lamp on and the house asleep.',
  p3: 'Twists, chills and the odd scream. Keep the lights on.',
  p4: 'See the world from your sofa, one story at a time.',
  p5: 'Stories that bend time, reality and your brain.',
  p6: 'Great books and the films and shows they became.',
  p7: 'Familiar, gentle favourites for low days and lazy evenings.',
  p8: 'Prize-winners and critics’ darlings worth the hype.',
  p9: 'Grey skies, a hot drink and a story to sink into.',
  p10: 'Old libraries, secret societies and beautiful, dangerous ideas.',
  p11: 'Bollywood classics, Indian authors and stories close to home.',
  p12: 'Maps, magic and kingdoms worth getting lost in.',
  p13: 'Shows you can finish in a weekend (no promises about sleep).',
  p14: 'The timeless greats, from Austen to Orwell.',
  p15: 'Ideas to start the week a little wiser.',
  p16: 'Real lives and real events, stranger than fiction.',
  p17: 'Ghosts, monsters and haunted houses for October and beyond.',
  p18: 'Pure comedy for when you just need to laugh.',
  p19: 'Rockets, aliens and the edges of the universe.',
  p20: 'Bring tissues. Beautiful stories about love and loss.',
  p21: 'Books people love to argue about over coffee.',
};

/** Finds or creates the curator account (it has no email or password, so nobody can log in as it). */
export async function curatorId(db) {
  const [found] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.username, CURATOR.username));
  if (found) return found.id;
  const [made] = await db.insert(schema.users).values(CURATOR).returning({ id: schema.users.id });
  return made.id;
}

export async function importPlaylists(db) {
  const ownerId = await curatorId(db);
  const keys = starter.map((p) => `starter:${p.id}`);
  const existing = new Set(
    (
      await db
        .select({ k: schema.playlists.seedKey })
        .from(schema.playlists)
        .where(inArray(schema.playlists.seedKey, keys))
    ).map((r) => r.k),
  );
  const titleRows = await db
    .select({ id: schema.titles.id, sourceKey: schema.titles.sourceKey })
    .from(schema.titles);
  const bySource = new Map(titleRows.map((t) => [t.sourceKey, t.id]));

  let added = 0;
  const base = Date.UTC(2026, 0, 1);
  for (const [i, p] of starter.entries()) {
    const seedKey = `starter:${p.id}`;
    if (existing.has(seedKey)) continue;
    const when = new Date(base + (starter.length - i) * 60000); // keeps the original order when sorted by date
    const [row] = await db
      .insert(schema.playlists)
      .values({
        ownerId,
        seedKey,
        name: p.name,
        description: DESCRIPTIONS[p.id] ?? null,
        background: p.background,
        art: p.art,
        icon: p.icon ?? null,
        isPublic: true,
        featured: true,
        createdAt: when,
        updatedAt: when,
      })
      .onConflictDoNothing({ target: schema.playlists.seedKey })
      .returning({ id: schema.playlists.id });
    if (!row) continue;
    const items = [...new Set(p.items)]
      .map((k) => bySource.get(k))
      .filter(Boolean)
      .map((titleId, position) => ({ playlistId: row.id, titleId, position }));
    if (items.length) await db.insert(schema.playlistItems).values(items).onConflictDoNothing();
    added++;
  }
  return { total: starter.length, added };
}
