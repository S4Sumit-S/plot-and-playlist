import { describe, it, expect } from 'vitest';
import { plan, bookGenresFromSubjects } from '../../db/sort-catalog.js';
import { isIndianMovie, isIndianShow } from '../../db/grow-cache.js';

const valid = new Set(['horror', 'comedy', 'drama', 'indian', 'nonfiction', 'romance', 'thriller', 'scifi']);

describe('which films and series are Indian', () => {
  it('goes by the first country or the first language', () => {
    expect(isIndianMovie({ country: 'India', language: 'Hindi, English' })).toBe(true);
    expect(isIndianMovie({ country: 'United States', language: 'Tamil' })).toBe(true);
    // India further down the list is usually a location or co-producer (Life of Pi)
    expect(isIndianMovie({ country: 'United States, Taiwan, India', language: 'English, Tamil' })).toBe(
      false,
    );
    expect(isIndianMovie({ country: 'Pakistan', language: 'Urdu' })).toBe(false);
    expect(isIndianShow({ country: 'IN', language: 'English' })).toBe(true);
    expect(isIndianShow({ country: 'US', language: 'Hindi' })).toBe(true);
    expect(isIndianShow({ country: 'GB', language: 'English' })).toBe(false);
  });
});

describe('sorting existing titles', () => {
  const film = (genres, extra = {}) => ({ type: 'MOVIE', title: 'Some Film', year: 2010, genres, ...extra });

  it('adds missing genres (at most two) and marks Indian titles', () => {
    expect(plan(film(['drama']), { genres: ['horror', 'comedy', 'romance'], indian: true }, valid)).toEqual({
      add: ['horror', 'comedy', 'indian'],
      remove: [],
    });
  });

  it('un-marks titles the source says are not Indian', () => {
    expect(plan(film(['scifi', 'indian']), { genres: [], indian: false }, valid).remove).toEqual(['indian']);
  });

  it('keeps the Indian tag when a known-title rule says so, or it is the only genre', () => {
    const rrr = film(['action', 'indian'], { title: 'RRR', year: 2022 });
    expect(plan(rrr, { genres: [], indian: false }, valid).remove).toEqual([]);
    expect(plan(film(['indian']), { genres: [], indian: false }, valid).remove).toEqual([]);
  });

  it('never marks books as Bollywood, and unknown sources change nothing', () => {
    expect(
      plan({ type: 'BOOK', title: 'B', genres: ['drama'] }, { genres: [], indian: true }, valid).add,
    ).toEqual([]);
    expect(plan(film(['drama', 'indian']), { genres: [], indian: null }, valid)).toEqual({
      add: [],
      remove: [],
    });
  });

  it('reads book genres from Open Library subjects, never calling a novel non-fiction', () => {
    expect(bookGenresFromSubjects(['Fiction', 'Ghost stories', 'History'])).toEqual(['horror']);
    expect(bookGenresFromSubjects(['Biography', 'History'])).toEqual(['nonfiction']);
    expect(bookGenresFromSubjects(['Love stories', 'Humorous fiction'])).toEqual(['romance', 'comedy']);
  });
});
