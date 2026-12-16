import { describe, it, expect } from 'vitest';
import { phaseOf, windowFor, daysLeft, whatCounts, whenText, percent } from '@/lib/challenge-rules';
import { earnedSlugs, badgeProgress, withContributions } from '@/lib/badges';
import { whereTo } from '@/lib/where-to';

const DAY = 86_400_000;

describe('challenge rules', () => {
  const now = new Date('2026-11-17T12:00:00Z');
  it('knows when fixed-date challenges run', () => {
    const c = { startsAt: '2027-01-01T00:00:00Z', endsAt: '2028-01-01T00:00:00Z' };
    expect(phaseOf(c, now)).toBe('upcoming');
    expect(phaseOf(c, new Date('2027-06-01'))).toBe('open');
    expect(phaseOf(c, new Date('2028-01-01T00:00:00Z'))).toBe('ended');
    expect(phaseOf({ durationDays: 30 }, now)).toBe('open');
  });
  it('gives personal windows from the day you join', () => {
    const w = windowFor({ durationDays: 30 }, now);
    expect(w.end - w.start).toBe(30 * DAY);
    expect(daysLeft({ durationDays: 30 }, now, new Date(now.getTime() + 10 * DAY))).toBe(20);
    expect(windowFor({}, now)).toEqual({ start: null, end: null });
    expect(daysLeft({}, now)).toBeNull();
  });
  it('describes what counts in plain words', () => {
    expect(whatCounts({ kind: 'titles', types: ['BOOK'] })).toBe('Mark books as Finished.');
    expect(whatCounts({ kind: 'titles', genre: 'horror' }, 'Horror')).toBe(
      'Mark Horror books, movies or series as Finished.',
    );
    expect(whatCounts({ kind: 'titles', types: ['MOVIE', 'SERIES'], needsRating: true })).toBe(
      'Mark movies or series as Finished and rate them.',
    );
    expect(whatCounts({ kind: 'pairs' })).toMatch(/adaptation/);
    expect(whenText({ durationDays: 14 })).toMatch(/14 days/);
    expect(whenText({})).toMatch(/No deadline/);
    expect(percent(3, 4)).toBe(75);
    expect(percent(9, 4)).toBe(100);
  });
});

describe('badge rules', () => {
  it('earns badges at their thresholds', () => {
    const m = withContributions({ books: 1, ratings: 1, posts: 10, comments: 15, followers: 9 });
    const slugs = earnedSlugs(m);
    expect(slugs).toEqual(expect.arrayContaining(['first-chapter', 'first-take', 'community-contributor']));
    expect(slugs).not.toContain('fan-favourite');
    expect(slugs).not.toContain('bookworm');
    expect(badgeProgress('bookworm', m)).toEqual({ have: 1, need: 50 });
    expect(badgeProgress('first-chapter', { books: 7 })).toEqual({ have: 1, need: 1 });
  });
});

describe('where to read or watch', () => {
  it('links books to Open Library, a library and the local Amazon', () => {
    const links = whereTo(
      { type: 'Book', title: 'Dune', creator: 'Frank Herbert', openLibraryId: 'OL893415W' },
      'IN',
    );
    expect(links[0].href).toBe('https://openlibrary.org/works/OL893415W');
    expect(links[1].href).toContain('worldcat.org');
    expect(links[2].href).toBe('https://www.amazon.in/s?k=Dune%20Frank%20Herbert&i=stripbooks');
    expect(whereTo({ type: 'Book', title: 'X & Y', creator: '' })[0].href).toBe(
      'https://openlibrary.org/search?q=X%20%26%20Y',
    );
  });
  it('links films and series to JustWatch for the visitor’s country', () => {
    expect(whereTo({ type: 'Movie', title: 'Dune: Part Two' }, 'GB')[0].href).toBe(
      'https://www.justwatch.com/uk/search?q=Dune%3A%20Part%20Two',
    );
    expect(whereTo({ type: 'Series', title: 'Dark' }, 'ZZ')[0].href).toBe(
      'https://www.justwatch.com/us/search?q=Dark',
    );
  });
});
