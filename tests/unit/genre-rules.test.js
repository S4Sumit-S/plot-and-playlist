import { describe, it, expect, vi } from 'vitest';
import { genresFor, norm, NEW_GENRES } from '@/lib/genre-rules';
import { GENRE_LABELS } from '@/services/catalog';
import { SECTIONS, THEMES } from '@/lib/genres';

vi.mock('@/lib/db', () => ({ db: {}, schema: {} }));

const g = (t) => genresFor(t).map((m) => m.genre);

describe('newer genres', () => {
  it('every new genre has a label, a tab and a theme', () => {
    const tabs = [...SECTIONS.books.genres, ...SECTIONS.movies.genres].map(([k]) => k);
    for (const k of NEW_GENRES) {
      expect(GENRE_LABELS[k]).toBeTruthy();
      expect(tabs).toContain(k);
      expect(THEMES[k]?.img).toMatch(/\.jpg$/);
    }
    // Book-only and screen-only genres sit on the right page
    const books = SECTIONS.books.genres.map(([k]) => k);
    const screen = SECTIONS.movies.genres.map(([k]) => k);
    for (const k of ['young-adult', 'graphic-novels', 'self-help']) expect(screen).not.toContain(k);
    for (const k of ['animation', 'historical', 'family', 'superhero']) expect(books).not.toContain(k);
  });

  it('normalises titles', () => {
    expect(norm('The Girl on the Train')).toBe('girl on the train');
    expect(norm('Rosemary’s Baby')).toBe(norm("Rosemary's Baby"));
  });

  it('tags well-known titles in a fitting genre', () => {
    expect(g({ title: 'Gone Girl', type: 'MOVIE', year: 2014, genres: ['thriller'] })).toEqual([
      'psychological-thriller',
    ]);
    expect(g({ title: 'The Shining', type: 'BOOK', year: 1977, genres: ['horror'] })).toEqual([
      'psychological-horror',
    ]);
    expect(g({ title: 'Saw', type: 'MOVIE', year: 2004, genres: ['horror'] })).toEqual(['gore']);
    expect(g({ title: 'The Hunger Games', type: 'BOOK', year: 2008, genres: ['scifi'] })).toEqual([
      'young-adult',
    ]);
    expect(g({ title: 'Maus', type: 'BOOK', genres: ['nonfiction'] })).toEqual(['graphic-novels']);
    expect(g({ title: 'Atomic Habits', type: 'BOOK', genres: ['nonfiction'] })).toEqual(['self-help']);
    expect(g({ title: 'The Dark Knight', type: 'MOVIE', year: 2008, genres: ['action'] })).toEqual([
      'superhero',
    ]);
    expect(g({ title: 'Oppenheimer', type: 'MOVIE', year: 2023, genres: ['drama'] })).toEqual(['historical']);
    // Animation first, then Family can build on it
    expect(g({ title: 'Toy Story', type: 'MOVIE', year: 1995, genres: ['comedy'] })).toEqual([
      'animation',
      'family',
    ]);
  });

  it('checks the year for names other works share', () => {
    expect(g({ title: 'Up', type: 'MOVIE', year: 2009, genres: ['comedy'] })).toContain('animation');
    expect(g({ title: 'Up', type: 'MOVIE', year: 1984, genres: ['drama'] })).toEqual([]);
    expect(g({ title: 'Saw', type: 'MOVIE', year: 2004, genres: ['horror'] })).toEqual(['gore']);
    expect(g({ title: 'Kill', type: 'MOVIE', year: 2024, genres: ['action'] })).toEqual(['gore', 'indian']);
    expect(g({ title: 'Kill', type: 'MOVIE', year: 2016, genres: ['action'] })).toEqual([]);
  });

  it('keeps book genres on books and screen genres on screen titles', () => {
    expect(g({ title: 'Atomic Habits', type: 'MOVIE', genres: ['documentary'] })).toEqual([]);
    expect(g({ title: 'The Dark Knight Returns', type: 'MOVIE', genres: ['action'] })).toEqual([]);
    expect(g({ title: 'Spirited Away', type: 'BOOK', genres: ['fantasy'] })).toEqual([]);
  });

  it('uses description clues only inside a fitting genre', () => {
    expect(
      genresFor({
        title: 'X1',
        type: 'BOOK',
        genres: ['thriller'],
        synopsis: 'An unreliable narrator unravels.',
      }),
    ).toEqual([{ genre: 'psychological-thriller', why: 'clue: unreliable narrator' }]);
    expect(
      g({ title: 'X2', type: 'MOVIE', genres: ['horror'], synopsis: 'A gruesome slasher at a summer camp.' }),
    ).toEqual(['gore']);
    expect(
      g({ title: 'X3', type: 'BOOK', genres: ['romance'], synopsis: 'A sixteen-year-old falls in love.' }),
    ).toEqual(['young-adult']);
    expect(
      g({ title: 'X4', type: 'BOOK', genres: ['fantasy'], synopsis: 'A beloved manga about pirates.' }),
    ).toEqual(['graphic-novels']);
    expect(
      g({
        title: 'X5',
        type: 'MOVIE',
        genres: ['drama'],
        synopsis: 'Soldiers in the trenches of World War I.',
      }),
    ).toEqual(['historical']);
    expect(
      g({ title: 'X6', type: 'MOVIE', genres: ['comedy'], synopsis: 'An animated tale of a talking dog.' }),
    ).toEqual(['animation', 'family']);
    expect(
      g({
        title: 'X7',
        type: 'MOVIE',
        genres: ['action'],
        synopsis: 'A reluctant superhero saves the city.',
      }),
    ).toEqual(['superhero']);
    // Not in a fitting genre: no tag
    expect(
      g({ title: 'X8', type: 'BOOK', genres: ['romance'], synopsis: 'She is obsessed with her ex.' }),
    ).toEqual([]);
    expect(
      g({ title: 'X9', type: 'MOVIE', genres: ['horror'], synopsis: 'Children play a deadly game.' }),
    ).toEqual([]);
    expect(
      g({ title: 'X10', type: 'MOVIE', genres: ['fantasy'], synopsis: 'A medieval kingdom at war.' }),
    ).toEqual([]);
  });

  it('finds Indian titles: Indian authors, well-known films and shows, and Indian-language clues', () => {
    expect(g({ title: 'Some Novel', type: 'BOOK', creator: 'Chetan Bhagat', genres: ['romance'] })).toEqual([
      'indian',
    ]);
    expect(
      genresFor({
        title: 'Of Course I Love You!',
        type: 'BOOK',
        creator: 'Durjoy Datta',
        genres: ['romance'],
      }),
    ).toEqual([{ genre: 'indian', why: 'Indian author' }]);
    expect(
      g({ title: 'Some Book', type: 'BOOK', creator: 'Sudha Murty & Someone', genres: ['nonfiction'] }),
    ).toContain('indian');
    expect(g({ title: '3 Idiots', type: 'MOVIE', year: 2009, genres: ['comedy'] })).toEqual(['indian']);
    expect(g({ title: 'Panchayat', type: 'SERIES', year: 2020, genres: ['comedy'] })).toEqual(['indian']);
    expect(g({ title: 'X', type: 'MOVIE', genres: ['action'], synopsis: 'A Telugu action epic.' })).toEqual([
      'indian',
    ]);
    // "India" alone isn't enough (plenty of foreign stories are set there), nor is a famous name from another year
    expect(
      g({ title: 'Y', type: 'MOVIE', genres: ['drama'], synopsis: 'A British couple travel across India.' }),
    ).toEqual([]);
    expect(g({ title: 'Queen', type: 'MOVIE', year: 2006, genres: ['drama'] })).toEqual([]);
    expect(g({ title: 'Queen', type: 'MOVIE', year: 2013, genres: ['drama'] })).toEqual(['indian']);
  });

  it('skips genres a title already has', () => {
    expect(g({ title: 'Saw', type: 'MOVIE', year: 2004, genres: ['horror', 'gore'] })).toEqual([]);
  });
});
