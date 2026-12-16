import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { discoverBooks, tvmazeCreators, showToCandidate, bookDescription } from '@/lib/metadata-sources';

describe('library growth helpers', () => {
  it('discoverBooks asks for the most-read books and keeps only trustworthy ratings', async () => {
    let asked = '';
    const get = async (url) => {
      asked = url;
      return {
        docs: [
          {
            key: '/works/OL1W',
            title: 'Rated',
            author_name: ['A'],
            cover_i: 1,
            ratings_average: 4.256,
            ratings_count: 40,
          },
          { key: '/works/OL2W', title: 'Thin', author_name: ['B'], ratings_average: 5, ratings_count: 1 },
        ],
      };
    };
    const [a, b] = await discoverBooks({ subject: 'horror', limit: 5 }, get);
    expect(asked).toContain('sort=readinglog');
    expect(asked).toContain('subject=horror');
    expect(a).toMatchObject({ title: 'Rated', rating: 4.26, hasCover: true, authors: ['A'] });
    expect(b.rating).toBeNull();
    expect(b.hasCover).toBe(false);
  });

  it('bookDescription handles both description shapes and drops source links', async () => {
    expect(await bookDescription('X', async () => ({ description: 'Plain text.' }))).toBe('Plain text.');
    expect(
      await bookDescription('X', async () => ({ description: { value: 'Nested. ([source][1])' } })),
    ).toBe('Nested.');
    expect(await bookDescription('X', async () => null)).toBeNull();
  });

  it('tvmazeCreators keeps unique creators only', async () => {
    const crew = [
      { type: 'Creator', person: { name: 'Jo' } },
      { type: 'Co-Creator', person: { name: 'Al' } },
      { type: 'Creator', person: { name: 'Jo' } },
      { type: 'Producer', person: { name: 'Zed' } },
    ];
    expect(await tvmazeCreators(1, async () => crew)).toEqual(['Jo', 'Al']);
  });

  it('showToCandidate reads rating, weight and country', () => {
    const c = showToCandidate({
      id: 7,
      name: 'Show',
      type: 'Scripted',
      language: 'Hindi',
      rating: { average: 8.1 },
      weight: 90,
      webChannel: { country: { code: 'IN' } },
      genres: ['Drama'],
    });
    expect(c).toMatchObject({
      rating: 8.1,
      weight: 90,
      language: 'Hindi',
      country: 'IN',
      showType: 'Scripted',
    });
  });

  it('the movie seed list is well formed', () => {
    const seeds = JSON.parse(readFileSync('data/movie-seeds.json', 'utf8'));
    const groups = Object.entries(seeds).filter(([k]) => !k.startsWith('_'));
    const all = groups.flatMap(([, list]) => list);
    expect(all.length).toBeGreaterThan(350);
    for (const [title, year] of all) {
      expect(typeof title).toBe('string');
      expect(year).toBeGreaterThan(1900);
    }
    expect(seeds.indian.length).toBeGreaterThanOrEqual(60);
  });
});
