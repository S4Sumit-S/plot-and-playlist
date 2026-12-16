import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Simple uptime check: GET /api/health
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: 'connected' });
  } catch {
    return Response.json({ ok: false, database: 'unreachable' }, { status: 503 });
  }
}
