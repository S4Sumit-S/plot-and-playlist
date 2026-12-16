// Seeds reference data: genres, badges, communities and challenges.
// Safe to run more than once (existing rows are left alone).
// Also imports the starter catalog (273 titles) without overwriting admin edits.
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import { poolConfig } from './connection.js';
import * as schema from './schema.js';
import { importCatalog } from './import-catalog.js';
import { importPlaylists } from './import-playlists.js';

const pool = new pg.Pool(poolConfig());
const db = drizzle(pool, { schema });

const GENRES = [
  ['romance', 'Romance'],
  ['thriller', 'Thriller'],
  ['horror', 'Horror'],
  ['mystery', 'Mystery & Crime'],
  ['fantasy', 'Fantasy'],
  ['scifi', 'Sci-Fi'],
  ['drama', 'Drama'],
  ['classics', 'Classics'],
  ['nonfiction', 'Non-Fiction'],
  ['comedy', 'Comedy'],
  ['documentary', 'Documentary'],
  ['action', 'Action & Adventure'],
];

const COMMUNITIES = [
  ['book-club', 'Book Club', 'book', 'linear-gradient(135deg,#c86a2a,#5a1a0a)'],
  ['movie-buffs', 'Movie Buffs', 'film', 'linear-gradient(135deg,#8a3a1a,#2a0c08)'],
  ['series-squad', 'Series Squad', 'tv', 'linear-gradient(135deg,#5a2a2a,#1a0a0a)'],
  ['rom-com-addicts', 'Rom-Com Addicts', 'heart', 'linear-gradient(135deg,#e2405a,#8a0a2a)'],
  ['thriller-mystery', 'Thriller & Mystery', 'finger', 'linear-gradient(135deg,#1a2a3a,#05080c)'],
  ['fantasy-realm', 'Fantasy Realm', 'sparkle', 'linear-gradient(135deg,#6b4fc8,#1a1040)'],
  ['sci-fi-society', 'Sci-Fi Society', 'planet', 'linear-gradient(135deg,#0f7f92,#03202a)'],
  ['desi-cinema-club', 'Desi Cinema Club', 'popcorn', 'linear-gradient(135deg,#e0782a,#7a1a10)'],
  ['non-fiction-nook', 'Non-Fiction Nook', 'brain', 'linear-gradient(135deg,#2f6f68,#0f2f2a)'],
];

async function main() {
  await db
    .insert(schema.genres)
    .values(GENRES.map(([slug, name]) => ({ slug, name })))
    .onConflictDoNothing({ target: schema.genres.slug });

  // Badges and challenges are created (and kept up to date) by the database migrations.

  await db
    .insert(schema.communities)
    .values(COMMUNITIES.map(([slug, name, icon, background]) => ({ slug, name, icon, background })))
    .onConflictDoNothing({ target: schema.communities.slug });

  // Promote the admin account if it already exists (new sign-ins are promoted automatically).
  if (process.env.ADMIN_EMAIL) {
    await db
      .update(schema.users)
      .set({ role: 'ADMIN' })
      .where(eq(schema.users.email, process.env.ADMIN_EMAIL.toLowerCase()));
  }

  const fixed = await repairDevNames();
  if (fixed) console.log(`✔ Fixed ${fixed} account name(s) saved as "undefined" by the developer login`);

  const cat = await importCatalog(db);
  const pls = await importPlaylists(db);
  console.log(`✔ Catalog: ${cat.total} titles (${cat.added} newly added), ${cat.pairs} book ↔ screen pairs`);
  console.log(`✔ Playlists: ${pls.total} starter playlists (${pls.added} newly added)`);

  const [g, b, c, ch] = await Promise.all([
    db.$count(schema.genres),
    db.$count(schema.badges),
    db.$count(schema.communities),
    db.$count(schema.challenges),
  ]);
  console.log(`✔ Seeded: ${g} genres, ${b} badges, ${c} communities, ${ch} challenges`);
}

// Earlier builds saved "undefined" as the name of developer-login accounts created without a display name.
// Give them the first part of their email instead (e.g. reader@example.com → "reader").
async function repairDevNames() {
  const { rows } = await pool.query(
    `select id, email, username from users where name = 'undefined' and email is not null`,
  );
  for (const u of rows) {
    const name = u.email.split('@')[0].slice(0, 60);
    let username = u.username;
    if (/^undefined\d*$/.test(username)) {
      const base = name
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '')
        .slice(0, 20)
        .padEnd(3, '_');
      username = base;
      for (let i = 2; (await pool.query('select 1 from users where username = $1', [username])).rowCount; i++)
        username = `${base}${i}`;
    }
    await pool.query('update users set name = $1, username = $2 where id = $3', [name, username, u.id]);
  }
  return rows.length;
}

main()
  .catch((e) => {
    console.error('✖ Seed failed:', e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
