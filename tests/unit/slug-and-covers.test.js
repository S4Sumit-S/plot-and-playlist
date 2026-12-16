import { describe, it, expect, vi } from 'vitest';
import { slugify, uniqueSlug } from '@/db/slug';
import { designFor, guessGenre, guessGenreFromNames, ALL_MOTIFS } from '@/lib/cover-palette';
import { coverFontSize, isLight } from '@/lib/cover-style';

vi.mock('@/lib/db', () => ({ db: {}, schema: {} }));
const { toHandle } = await import('@/services/users');

describe('slugs', () => {
  it('makes readable URL slugs', () => {
    expect(slugify("The Hitchhiker's Guide to the Galaxy")).toBe('the-hitchhikers-guide-to-the-galaxy');
    expect(slugify('Pride & Prejudice (2005)')).toBe('pride-and-prejudice-2005');
    expect(slugify('Amélie')).toBe('amelie');
    expect(slugify('Mission: Impossible – Fallout')).toBe('mission-impossible-fallout');
  });
  it('avoids clashes', () => {
    const taken = new Set(['dune']);
    expect(uniqueSlug('dune', taken)).toBe('dune-2');
    expect(uniqueSlug('dune', taken)).toBe('dune-3');
  });
});

describe('usernames', () => {
  it('makes URL-safe handles and pads short ones', () => {
    expect(toHandle('Cheshta Dass')).toBe('cheshtadass');
    expect(toHandle('Zoë O’Brien!')).toBe('zoeobrien');
    expect(toHandle('Al')).toBe('readeral');
  });
});

describe('designed covers', () => {
  it('is stable per title and uses the genre palette', () => {
    const a = designFor('Some Book', 'horror');
    expect(designFor('Some Book', 'horror')).toEqual(a);
    expect(a.coverColors).toHaveLength(2);
    expect(ALL_MOTIFS).toContain(a.coverMotif);
  });
  it('maps TMDB genres to ours', () => {
    expect(guessGenre([27, 53])).toBe('horror');
    expect(guessGenre([99999])).toBe('drama');
    expect(guessGenreFromNames(['Crime', 'Drama'])).toBe('mystery');
    expect(guessGenreFromNames(['Science-Fiction'])).toBe('scifi');
    expect(guessGenreFromNames([])).toBe('drama');
  });
  it('sizes cover titles to fit', () => {
    expect(isLight('#ffffff')).toBe(true);
    expect(isLight('#1a1a1a')).toBe(false);
    expect(coverFontSize('INTERSTELLAR', 'f-osw', false)).toBeLessThan(22);
    expect(coverFontSize('It', 'f-osw', false)).toBe(46);
  });
});
