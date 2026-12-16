import net from 'node:net';

// When a database name has both IPv6 and IPv4 addresses, Node tries them in turn and by default
// gives each only 250 ms. On a busy start-up that can cut off the working address and leave the
// connection stuck on one the network can't reach (seen as ETIMEDOUT). Give each attempt 2.5 s.
if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === 'function') {
  net.setDefaultAutoSelectFamily(true);
  net.setDefaultAutoSelectFamilyAttemptTimeout(Number(process.env.DATABASE_ADDRESS_ATTEMPT_MS || 2500));
}

// One place that turns DATABASE_URL into connection settings, used by the app and every script.
// SSL settings in the address (sslmode=…) are read here and passed to the driver directly,
// which keeps connections encrypted and verified and avoids the driver's "SSL mode" warning.
export function poolConfig(env = process.env) {
  if (!env.DATABASE_URL)
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  const url = new URL(env.DATABASE_URL);
  const mode = url.searchParams.get('sslmode');
  for (const p of ['sslmode', 'channel_binding', 'uselibpqcompat']) url.searchParams.delete(p);
  const wantSsl = env.DATABASE_SSL === 'true' || (mode && mode !== 'disable');
  return {
    connectionString: url.toString(),
    // Certificates are verified by default; set DATABASE_SSL_VERIFY=false only for hosts with self-signed certificates.
    ssl: wantSsl ? { rejectUnauthorized: env.DATABASE_SSL_VERIFY !== 'false' } : undefined,
    max: Number(env.DATABASE_POOL_MAX || 10),
    // Give up on a connection attempt after 15 s (instead of hanging ~20–75 s), and keep
    // connections alive so Wi-Fi or sleep doesn't leave dead ones in the pool.
    connectionTimeoutMillis: Number(env.DATABASE_CONNECT_TIMEOUT_MS || 15000),
    // Opening a connection to a far-away database takes most of a second, so keep idle ones for
    // 4 minutes (Neon's free plan sleeps after 5 minutes without queries, which closes them anyway).
    idleTimeoutMillis: Number(env.DATABASE_IDLE_MS || 4 * 60 * 1000),
    keepAlive: true,
  };
}
