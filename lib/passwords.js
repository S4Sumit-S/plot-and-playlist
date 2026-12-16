// Password hashing with scrypt (built into Node, nothing to install, works the same on Windows).
// Stored format: scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>, so the settings can be raised later
// without breaking old passwords.
import { scrypt as scryptCb, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

export * from './password-rules.js';

const scrypt = promisify(scryptCb);
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(String(password).normalize('NFKC'), salt, KEYLEN, {
    N,
    r: R,
    p: P,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

// Used when no account matches, so a wrong email takes as long as a wrong password.
let dummy;
async function dummyHash() {
  dummy ??= await hashPassword('not-a-real-password');
  return dummy;
}

export async function verifyPassword(password, stored) {
  const target = stored || (await dummyHash());
  const [algo, n, r, p, saltB64, hashB64] = target.split('$');
  if (algo !== 'scrypt' || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const key = await scrypt(
    String(password ?? '').normalize('NFKC'),
    Buffer.from(saltB64, 'base64'),
    expected.length,
    {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: 64 * 1024 * 1024,
    },
  );
  return Boolean(stored) && timingSafeEqual(key, expected);
}

/** Random token for reset links, and the hash we store instead of the token. */
export function newToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
export const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');
