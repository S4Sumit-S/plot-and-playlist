// Password and email rules shared by the server and the sign-up form (no Node-only code here).

// A short list of the most-used passwords. Long lists belong in a breach-check service later.
const COMMON = new Set(
  `password password1 password123 12345678 123456789 1234567890 qwerty123 qwertyuiop 11111111 00000000
  iloveyou abc12345 admin123 welcome1 letmein1 football baseball sunshine princess dragon123 monkey123
  passw0rd p@ssw0rd 1q2w3e4r 1qaz2wsx zaq12wsx asdfghjkl starwars superman trustno1 whatever
  plotandplaylist theplotandplaylist`.split(/\s+/),
);

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Why a password isn't allowed, or null. */
export function passwordProblem(password, { email, name, username } = {}) {
  const pw = String(password ?? '');
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (pw.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  const low = pw.toLowerCase();
  if (COMMON.has(low)) return 'That password is too common. Pick something harder to guess.';
  if (/^(.)\1+$/.test(pw)) return 'That password is too easy to guess.';
  const personal = [email?.split('@')[0], name, username]
    .filter((x) => x && x.length >= 4)
    .map((x) => x.toLowerCase());
  if (personal.some((x) => low === x || low.includes(x.replace(/\s+/g, ''))))
    return 'Don’t use your name, username or email in your password.';
  return null;
}

/** 0–4 strength score for the meter on the sign-up page (a hint only; passwordProblem decides). */
export function passwordStrength(password) {
  const pw = String(password ?? '');
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length >= 16) score++;
  if (COMMON.has(pw.toLowerCase())) score = 0;
  return Math.min(4, score);
}

export const normaliseEmail = (email) =>
  String(email ?? '')
    .trim()
    .toLowerCase();
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
