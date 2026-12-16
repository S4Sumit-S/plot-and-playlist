import { describe, it, expect, vi } from 'vitest';

// These helpers are pure; stub the database module so no connection is needed.
vi.mock('@/lib/db', () => ({ db: {}, schema: {} }));
const { best, shuffle, score, hasGenre, isBook, isScreen } = await import('@/services/catalog');

const t = (type, rating, genres = ['drama']) => ({ type, rating, genres });

describe('catalog helpers', () => {
  it('puts book (/5) and screen (/10) ratings on one scale', () => {
    expect(score(t('Book', 4.5))).toBe(0.9);
    expect(score(t('Movie', 9))).toBe(0.9);
  });

  it('best() sorts by normalised score and limits', () => {
    const list = [t('Book', 3), t('Movie', 9.5), t('Series', 7), t('Book', 4.9)];
    const top = best(list, 2).map(score);
    expect(top[0]).toBeCloseTo(0.98);
    expect(top[1]).toBeCloseTo(0.95);
  });

  it('shuffle() is repeatable for the same seed and keeps every item', () => {
    const a = shuffle([1, 2, 3, 4, 5, 6], 7);
    expect(shuffle([1, 2, 3, 4, 5, 6], 7)).toEqual(a);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('type and genre filters', () => {
    expect(isBook(t('Book', 1))).toBe(true);
    expect(isScreen(t('Series', 1))).toBe(true);
    expect(hasGenre('horror', 'mystery')(t('Book', 1, ['drama', 'mystery']))).toBe(true);
    expect(hasGenre('horror')(t('Book', 1, ['drama']))).toBe(false);
  });
});
