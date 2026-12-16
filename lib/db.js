import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/db/schema';
import { poolConfig } from '@/db/connection';

// One connection pool per server process (reused across hot reloads in development).
const globalForDb = globalThis;

function createPool() {
  const pool = new Pool(poolConfig());
  // When the database closes an idle connection (e.g. Neon going to sleep), the pool drops it and
  // opens a fresh one next time. Without this listener Node would treat it as a crash.
  pool.on('error', (err) => console.warn(`Database connection closed: ${err.message}`));
  return pool;
}

export const pool = globalForDb.__pgPool ?? createPool();
if (process.env.NODE_ENV !== 'production') globalForDb.__pgPool = pool;

export const db = drizzle(pool, { schema });
export { schema };
