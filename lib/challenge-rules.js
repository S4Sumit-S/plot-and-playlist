// Challenge rules that both the server and the browser use: when a challenge runs and what counts.
// Nothing here talks to the database, so it can be tested on its own.

export const KINDS = {
  titles: { label: 'Finished titles', short: 'Finish titles' },
  pairs: { label: 'Book + adaptation pairs', short: 'Finish a book and its adaptation' },
  genres: { label: 'Different genres', short: 'Finish titles from different genres' },
  reviews: { label: 'Written reviews', short: 'Write reviews' },
};

export const TYPE_WORDS = { BOOK: 'books', MOVIE: 'movies', SERIES: 'series' };

/** A review counts towards a review challenge once it's at least this long. */
export const MIN_REVIEW_CHARS = 40;

const DAY = 86_400_000;

/**
 * Where a challenge is in its life: upcoming (fixed dates, not started), open, or ended.
 * Challenges with a personal window ("30 days from when you join") or no dates are always open.
 */
export function phaseOf(c, now = new Date()) {
  if (c.startsAt && now < new Date(c.startsAt)) return 'upcoming';
  if (c.endsAt && now >= new Date(c.endsAt)) return 'ended';
  return 'open';
}

/** The dates that count for one member: fixed dates, a personal window from joining, or all time. */
export function windowFor(c, joinedAt) {
  if (c.startsAt || c.endsAt)
    return {
      start: c.startsAt ? new Date(c.startsAt) : null,
      end: c.endsAt ? new Date(c.endsAt) : null,
    };
  if (c.durationDays && joinedAt) {
    const start = new Date(joinedAt);
    return { start, end: new Date(start.getTime() + c.durationDays * DAY) };
  }
  return { start: null, end: null };
}

/** Whole days left in a member's window (null when there's no end). */
export function daysLeft(c, joinedAt, now = new Date()) {
  const { end } = windowFor(c, joinedAt);
  if (!end) return null;
  return Math.max(0, Math.ceil((end - now) / DAY));
}

/** One plain sentence about what counts, e.g. "Finish horror books, movies or series". */
export function whatCounts(c, genreLabel) {
  if (c.kind === 'pairs')
    return 'Read a book and watch its adaptation (both marked Finished) to fill a square.';
  if (c.kind === 'reviews')
    return `Write a review of a couple of sentences or more (${MIN_REVIEW_CHARS}+ characters) on any title.`;
  const types = c.types?.length ? c.types.map((t) => TYPE_WORDS[t]).filter(Boolean) : null;
  const what = types ? joinWords(types, 'or') : 'books, movies or series';
  const genre = c.genre && genreLabel ? `${genreLabel} ` : '';
  if (c.kind === 'genres') return `Finish ${what}; each different genre adds one.`;
  return `Mark ${genre}${what} as Finished${c.needsRating ? ' and rate them' : ''}.`;
}

/** When it runs, in words (dates are formatted by the caller so they show in the reader's time zone). */
export function whenText(c) {
  if (c.durationDays && !c.startsAt && !c.endsAt)
    return `${c.durationDays} days, starting the moment you join.`;
  if (!c.startsAt && !c.endsAt) return 'No deadline: everything on your shelves counts.';
  return null; // fixed dates: shown with the reader's local date
}

export function joinWords(list, word = 'and') {
  if (list.length <= 1) return list[0] || '';
  return `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`;
}

export const percent = (n, goal) => (goal > 0 ? Math.min(100, Math.round((n / goal) * 100)) : 0);
