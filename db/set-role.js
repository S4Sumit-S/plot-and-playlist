// Gives an account a role from the terminal. On the live site this is the only way to make the
// first admin (signing up with ADMIN_EMAIL only makes an admin on your own computer).
//   npm run user:role -- you@example.com admin        (or: moderator, user)
import 'dotenv/config';
import pg from 'pg';
import { poolConfig } from './connection.js';
import { normaliseEmail } from '../lib/passwords.js';

const email = normaliseEmail(process.argv[2]);
const role = String(process.argv[3] || '').toUpperCase();
if (!email || !['ADMIN', 'MODERATOR', 'USER'].includes(role)) {
  console.log('Usage: npm run user:role -- you@example.com admin   (roles: admin, moderator, user)');
  process.exit(1);
}

const pool = new pg.Pool(poolConfig());
try {
  const { rows } = await pool.query('select id, role from users where email = $1', [email]);
  if (!rows.length) {
    console.log(`✖ No account has the email ${email}. Sign up on the site first, then run this again.`);
    process.exitCode = 1;
  } else if (rows[0].role === 'ADMIN' && role !== 'ADMIN') {
    const { rows: admins } = await pool.query("select count(*)::int as n from users where role = 'ADMIN'");
    if (admins[0].n <= 1) {
      console.log('✖ That is the last admin. Make someone else an admin first.');
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) {
    await pool.query('update users set role = $1 where email = $2', [role, email]);
    console.log(
      `✔ ${email} is now ${role.toLowerCase()}. It takes effect within 5 minutes (or log out and in).`,
    );
  }
} finally {
  await pool.end();
}
