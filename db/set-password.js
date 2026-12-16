// Sets the password for an account from the terminal. Handy for your admin account, or if someone is
// locked out and no email service is set up.
//   npm run user:password -- you@example.com
import 'dotenv/config';
import readline from 'node:readline';
import pg from 'pg';
import { poolConfig } from './connection.js';
import { hashPassword, passwordProblem, normaliseEmail } from '../lib/passwords.js';

const email = normaliseEmail(process.argv[2]);
if (!email) {
  console.log('Usage: npm run user:password -- you@example.com');
  process.exit(1);
}

// One reader for both questions, with typed characters shown as *.
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: process.stdin.isTTY,
});
const lines = [];
const waiting = [];
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
rl.on('close', () => waiting.splice(0).forEach((r) => r('')));
let hiding = false;
rl._writeToOutput = (s) => rl.output.write(hiding ? s.replace(/[^\r\n]/g, '*') : s);

/** Asks a question without showing what's typed. */
function askHidden(question) {
  process.stdout.write(question);
  hiding = true;
  return new Promise((resolve) => {
    const done = (a) => {
      hiding = false;
      if (process.stdin.isTTY) process.stdout.write('\n');
      resolve(a);
    };
    if (lines.length) done(lines.shift());
    else waiting.push(done);
  });
}

const pool = new pg.Pool(poolConfig());
try {
  const { rows } = await pool.query('select id, name, username, email from users where email = $1', [email]);
  if (!rows.length) {
    console.log(`✖ No account has the email ${email}.`);
    process.exitCode = 1;
  } else {
    const u = rows[0];
    console.log(`Setting a new password for ${u.name || u.username} (${u.email}).`);
    const pw = await askHidden('New password: ');
    const problem = passwordProblem(pw, u);
    if (problem) {
      console.log(`✖ ${problem}`);
      process.exitCode = 1;
    } else if ((await askHidden('Type it again: ')) !== pw) {
      console.log('✖ The two passwords don’t match. Nothing was changed.');
      process.exitCode = 1;
    } else {
      await pool.query(
        'update users set password_hash = $1, session_version = session_version + 1 where id = $2',
        [await hashPassword(pw), u.id],
      );
      await pool.query('delete from auth_attempts where key = $1', [`login:email:${u.email}`]);
      console.log(
        '✔ Password saved. Log in at /login with this email and password. Other devices were signed out.',
      );
    }
  }
} finally {
  rl.close();
  await pool.end();
}
