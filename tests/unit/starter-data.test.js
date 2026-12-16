import { describe, it, expect } from 'vitest';
import catalog from '@/data/catalog.json';

const GENRES = [
  'romance',
  'thriller',
  'horror',
  'mystery',
  'fantasy',
  'scifi',
  'drama',
  'comedy',
  'nonfiction',
  'classics',
  'action',
  'documentary',
];

describe('starter catalog file', () => {
  it('has 273 complete titles with unique ids', () => {
    expect(catalog).toHaveLength(273);
    expect(new Set(catalog.map((t) => t.id)).size).toBe(catalog.length);
    for (const t of catalog) {
      expect(t.title).toBeTruthy();
      expect(t.creator).toBeTruthy();
      expect(['Book', 'Movie', 'Series']).toContain(t.type);
      expect(t.genres.length).toBeGreaterThan(0);
      for (const g of t.genres) expect(GENRES).toContain(g);
      expect(t.font).toMatch(/^f-/);
      expect(t.motif).toBeTruthy();
      expect(t.colors).toHaveLength(2);
      expect(t.rating).toBeLessThanOrEqual(t.type === 'Book' ? 5 : 10);
    }
  });
});
