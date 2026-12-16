// Command line:  npm run covers:sync            (titles never looked up)
//                npm run covers:sync -- --retry (also retry ones that found nothing before)
//                npm run covers:sync -- --limit 50
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { poolConfig } from './connection.js';
import * as schema from './schema.js';
import { syncMetadata, countNeedingSync, keysFromEnv } from './sync-metadata.js';
import { screenSources } from '../lib/metadata-sources.js';

const args = process.argv.slice(2);
const retry = args.includes('--retry');
const limitArg = args.indexOf('--limit');
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : 10000;
const keys = keysFromEnv();
const sources = screenSources(keys);

const pool = new pg.Pool(poolConfig());
const db = drizzle(pool, { schema });

try {
  console.log(
    `Sources: books → Open Library · series → ${sources.series} · movies → ${sources.movies || 'skipped (add OMDB_API_KEY to .env)'}` +
      (keys.omdb ? ' · IMDb ratings → OMDb' : ''),
  );
  const todo = await countNeedingSync(db, { retry, keys });
  console.log(`Looking up ${Math.min(todo, limit)} title(s)… (books take about a second each)\n`);
  const r = await syncMetadata(db, { limit, retry, keys, log: console.log });
  console.log(`\n✔ Done. Updated: ${r.updated} · Nothing found: ${r.notFound} · Failed: ${r.failed}`);
  if (r.skipped) console.log(`ℹ ${r.skipped} movie(s) skipped: fix the OMDb key, then run this again.`);
  if (r.failed)
    console.log('Run it again later to retry failures, or add details by hand in the admin area.');
} catch (e) {
  console.error('✖ Sync failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
