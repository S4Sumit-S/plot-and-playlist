// Checks the connection to your database step by step and says what is wrong.
// Run: node db/check.js   (or npm run db:check)
import 'dotenv/config';
import dns from 'node:dns/promises';
import net from 'node:net';
import pg from 'pg';
import { poolConfig } from './connection.js';

const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => console.log(`  ✖ ${m}`);
const tip = (m) => console.log(`    → ${m}`);

if (!process.env.DATABASE_URL) {
  bad('DATABASE_URL is missing. Make sure the .env file is in this project folder (next to package.json).');
  process.exit(1);
}

let url;
try {
  url = new URL(process.env.DATABASE_URL);
} catch {
  bad('DATABASE_URL in .env is not a valid address. Copy it again from Neon (Connect → direct connection).');
  process.exit(1);
}
const host = url.hostname;
const port = Number(url.port || 5432);
console.log(`\nChecking ${host}:${port}  (database "${url.pathname.slice(1)}", user "${url.username}")\n`);

// 1. DNS: can we turn the name into an address?
console.log('1. Finding the server (DNS)');
let addrs = [];
try {
  addrs = await dns.lookup(host, { all: true });
  ok(`Found: ${addrs.map((a) => a.address).join(', ')}`);
} catch (e) {
  bad(`Could not find the server (${e.code}).`);
  tip('Check your internet connection, and that the host name in .env is spelled correctly.');
  tip('Try another network (e.g. a phone hotspot), or set your DNS to 1.1.1.1 or 8.8.8.8.');
  process.exit(1);
}

// 2. TCP: can we open a connection to port 5432?
console.log(`\n2. Opening a connection to port ${port}`);
const tryConnect = (address, family) =>
  new Promise((resolve) => {
    const start = Date.now();
    const s = net.connect({ host: address, port, family, timeout: 8000 });
    s.once('connect', () => (s.destroy(), resolve({ ok: true, ms: Date.now() - start })));
    s.once('timeout', () => (s.destroy(), resolve({ ok: false, why: 'timed out after 8 s' })));
    s.once('error', (e) => resolve({ ok: false, why: e.code || e.message }));
  });
let reachable = false;
const reachableList = [];
for (const a of addrs) {
  const r = await tryConnect(a.address, a.family);
  if (r.ok) ok(`${a.address} (IPv${a.family}) answered in ${r.ms} ms`);
  else bad(`${a.address} (IPv${a.family}): ${r.why}`);
  reachableList.push(r.ok);
  reachable ||= r.ok;
}
if (!reachable && ['localhost', '127.0.0.1', '::1'].includes(host)) {
  console.log('');
  bad('Nothing is answering on this computer. Your local PostgreSQL is not running.');
  tip('Start it (e.g. "docker compose up -d", or the PostgreSQL service in Windows Services).');
  process.exit(1);
}
if (!reachable) {
  console.log('');
  bad('Your computer cannot reach the database server. This is a network block, not a code problem.');
  tip('Most likely: this Wi-Fi (college, office, hostel, some home routers) blocks port 5432.');
  tip('Try a phone hotspot. If it works there, the network is the cause.');
  tip('Also try: turning off any VPN, proxy or antivirus "web shield"; setting DNS to 1.1.1.1.');
  process.exit(1);
}

const failed = addrs.filter((a, i) => a && !reachableList[i]);
if (failed.length) {
  const fams = [...new Set(failed.map((a) => `IPv${a.family}`))].join(' and ');
  console.log('');
  tip(`Your network can't reach the ${fams} address(es). That's fine as long as one of the others works:`);
  tip('the app now waits long enough for a working address instead of getting stuck on a blocked one.');
}

// 3. Postgres: can we sign in and run a query? (connects the same way the app does)
console.log('\n3. Signing in and running a query (3 times: the first can be slower while Neon wakes up)');
const pool = new pg.Pool({ ...poolConfig(), max: 1, idleTimeoutMillis: 1, connectionTimeoutMillis: 30000 });
try {
  let rows;
  for (let i = 1; i <= 3; i++) {
    const start = Date.now();
    ({ rows } = await pool.query('select current_database() as db, now() as at'));
    ok(`Attempt ${i}: signed in to "${rows[0].db}" in ${Date.now() - start} ms`);
    await new Promise((r) => setTimeout(r, 50)); // let the connection close so the next attempt reconnects
  }
  const { rows: u } = await pool.query('select count(*)::int as n from users');
  ok(`${u[0].n} user account(s) in the database`);
  console.log('\n✔ The database connection works.\n');
} catch (e) {
  bad(`${e.code || ''} ${e.message}`);
  if (/password|authentication/i.test(e.message))
    tip('The password in .env is wrong or was reset. Copy the connection string again from Neon.');
  else if (/does not exist/i.test(e.message))
    tip('Run "npm run setup" to create the tables, or check the database name in .env.');
  else if (/quota|limit|suspend/i.test(e.message))
    tip('Your Neon project hit a free-plan limit. Check the Neon dashboard.');
  else tip('Open the Neon dashboard and check the project is active (not suspended or over its limits).');
  process.exitCode = 1;
} finally {
  await pool.end();
}
