// Applies any pending migrations in db/migrations. Safe to run on every deploy.
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { poolConfig } from './connection.js';
import { fileURLToPath } from 'node:url';

const pool = new pg.Pool(poolConfig());
try {
  await migrate(drizzle(pool), { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) });
  console.log('✔ Database is up to date');
} catch (e) {
  console.error('✖ Migration failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
