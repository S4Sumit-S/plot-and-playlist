// Rules for shelves, progress, reading goals and usernames. Plain functions, no database: easy to test.

export const STATUSES = ['WANT', 'IN_PROGRESS', 'FINISHED', 'DROPPED'];

/** Movies are watched in one go, so they only have "Want" and "Watched". */
export const allowedStatuses = (type) => (type === 'MOVIE' ? ['WANT', 'FINISHED'] : STATUSES);

const LABELS = {
  BOOK: { WANT: 'Want to Read', IN_PROGRESS: 'Reading', FINISHED: 'Read', DROPPED: 'Did not finish' },
  MOVIE: { WANT: 'Want to Watch', FINISHED: 'Watched' },
  SERIES: { WANT: 'Want to Watch', IN_PROGRESS: 'Watching', FINISHED: 'Finished', DROPPED: 'Dropped' },
};
/** "Want to Read", "Watching"… type is BOOK | MOVIE | SERIES (or Book | Movie | Series). */
export const shelfLabel = (type, status) => LABELS[String(type).toUpperCase()]?.[status] || status;

/** Group headings for the My Lists tab. */
export const SHELF_TABS = [
  ['WANT', 'Want to Read / Watch'],
  ['IN_PROGRESS', 'In Progress'],
  ['FINISHED', 'Finished'],
  ['DROPPED', 'Dropped'],
];

/**
 * Works out dates and progress when a title moves to a new shelf.
 * prev: the existing entry (or null). Returns the fields to store.
 */
export function applyStatus(prev, status, type, now = new Date()) {
  const p = prev || {};
  const next = {
    status,
    startedAt: p.startedAt ?? null,
    finishedAt: p.finishedAt ?? null,
    progress: p.progress ?? null,
    progressOf: p.progressOf ?? null,
  };
  if (status === 'WANT') Object.assign(next, { startedAt: null, finishedAt: null, progress: null });
  if (status === 'IN_PROGRESS') Object.assign(next, { startedAt: next.startedAt || now, finishedAt: null });
  if (status === 'DROPPED') next.finishedAt = null;
  if (status === 'FINISHED') {
    next.startedAt = next.startedAt || now;
    next.finishedAt = p.status === 'FINISHED' && p.finishedAt ? p.finishedAt : now;
    if (type === 'BOOK') next.progress = 100;
    if (type === 'SERIES' && next.progressOf) next.progress = next.progressOf;
  }
  return next;
}

/** 0–100 for progress bars. Books store a percentage; series store episodes watched of total. */
export function progressPercent(entry, type) {
  if (!entry) return 0;
  if (entry.status === 'FINISHED') return 100;
  if (type === 'BOOK') return clamp(entry.progress ?? 0, 0, 100);
  if (type === 'SERIES' && entry.progressOf)
    return clamp(Math.round(((entry.progress ?? 0) / entry.progressOf) * 100), 0, 100);
  return 0;
}

/** "65%", "Ep 3 / 6" */
export function progressText(entry, type) {
  if (type === 'SERIES' && entry?.progressOf) return `Ep ${entry.progress ?? 0} / ${entry.progressOf}`;
  if (type === 'SERIES' && entry?.progress) return `Ep ${entry.progress}`;
  return `${progressPercent(entry, type)}%`;
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, Number(n) || 0));

/**
 * Reading-goal pace: where you "should" be today, and how far ahead/behind you are.
 * diff > 0 means ahead of schedule.
 */
export function goalPace(target, done, date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 1);
  const end = new Date(date.getFullYear() + 1, 0, 1);
  const fraction = (date - start) / (end - start);
  const expected = Math.floor(target * fraction);
  return {
    expected,
    diff: done - expected,
    percent: target ? clamp(Math.round((done / target) * 100), 0, 100) : 0,
    remaining: Math.max(0, target - done),
  };
}

export function goalMessage(target, done, date = new Date()) {
  const { diff, remaining } = goalPace(target, done, date);
  if (remaining === 0) return 'Goal reached! 🎉';
  if (diff > 0) return `${remaining} to go — you're ${diff} book${diff === 1 ? '' : 's'} ahead of schedule!`;
  if (diff < 0) return `${remaining} to go — ${-diff} behind schedule, you can catch up!`;
  return `${remaining} to go — right on schedule.`;
}

// Usernames: 3–24 characters, lowercase letters, numbers and underscores.
export const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const RESERVED = new Set([
  'admin',
  'administrator',
  'moderator',
  'mod',
  'support',
  'help',
  'api',
  'settings',
  'profile',
  'welcome',
  'login',
  'logout',
  'signup',
  'search',
  'books',
  'movies',
  'series',
  'title',
  'titles',
  'community',
  'playlists',
  'quiz',
  'about',
  'privacy',
  'terms',
  'theplotandplaylist',
  'plotandplaylist',
  'null',
  'undefined',
  'me',
]);
export function usernameProblem(u) {
  if (!USERNAME_RE.test(u)) return 'Use 3–24 lowercase letters, numbers or underscores.';
  if (RESERVED.has(u)) return 'That username is reserved. Please pick another.';
  return null;
}
