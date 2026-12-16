// Gives existing titles the newer genres (see lib/genre-rules.js). Only adds genres, never removes
// any, so it's safe to run again.
//   npm run catalog:genres                show the matches and tag them
//   npm run catalog:genres -- --dry-run   show the matches, change nothing
import 'dotenv/config';
import pg from 'pg';
import { pathToFileURL } from 'node:url';
import { poolConfig } from './connection.js';
import { genresFor, NEW_GENRES } from '../lib/genre-rules.js';

/** Tags every title that should have one of the new genres. Returns { added, byGenre }. */
export async function tagNewGenres(pool, { dryRun = false, log = console.log } = {}) {
  const { rows: genres } = await pool.query('select id, slug, name from genres where slug = any($1)', [
    NEW_GENRES,
  ]);
  const genre = Object.fromEntries(genres.map((g) => [g.slug, g]));
  const missing = NEW_GENRES.filter((g) => !genre[g]);
  if (missing.length)
    throw new Error(`Run "npm run db:migrate" first (missing genres: ${missing.join(', ')}).`);

  const { rows } = await pool.query(`
    select t.id, t.title, t.type, t.year, t.creator, t.synopsis,
      coalesce(array_agg(g.slug) filter (where g.slug is not null), '{}') as genres
    from titles t
    left join title_genres tg on tg.title_id = t.id
    left join genres g on g.id = tg.genre_id
    group by t.id`);

  const byGenre = Object.fromEntries(NEW_GENRES.map((g) => [g, []]));
  for (const t of rows) for (const m of genresFor(t)) byGenre[m.genre].push({ ...t, why: m.why });

  const counts = await pool.query(
    `select g.slug, count(*)::int as n from title_genres tg join genres g on g.id = tg.genre_id
     where g.slug = any($1) group by g.slug`,
    [NEW_GENRES],
  );
  const already = Object.fromEntries(counts.rows.map((r) => [r.slug, r.n]));

  let added = 0;
  for (const g of NEW_GENRES) {
    const items = byGenre[g];
    log(
      `\n${genre[g].name}: ${items.length} title${items.length === 1 ? '' : 's'} ${dryRun ? 'would be ' : ''}tagged` +
        (already[g] ? ` (${already[g]} already had it)` : ''),
    );
    for (const t of items.slice(0, 20))
      log(
        `  ${t.type.padEnd(6)} ${t.title}${t.year ? ` (${t.year})` : ''}  ← ${t.why === 'known' ? 'well-known title' : t.why}`,
      );
    if (items.length > 20) log(`  …and ${items.length - 20} more`);
    if (dryRun || !items.length) continue;
    const { rowCount } = await pool.query(
      `insert into title_genres (title_id, genre_id, is_primary)
       select unnest($1::text[]), $2, false
       on conflict do nothing`,
      [items.map((t) => t.id), genre[g].id],
    );
    added += rowCount;
  }
  return { added, byGenre };
}

// Run directly: npm run catalog:genres
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dryRun = process.argv.includes('--dry-run');
  const pool = new pg.Pool(poolConfig());
  try {
    const { added } = await tagNewGenres(pool, { dryRun });
    console.log(
      dryRun
        ? '\nDry run: nothing was changed. Run without --dry-run to tag them.'
        : `\n✔ Added ${added} genre tag${added === 1 ? '' : 's'}. Restart the site (or wait 5 minutes) to see them.` +
            '\n  Disagree with one? Untick that genre in Admin → Titles.',
    );
  } catch (e) {
    console.error(`✖ ${e.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
