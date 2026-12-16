// Runs against the database in DATABASE_URL (after `npm run setup`). Skipped when no database is configured.
import 'dotenv/config';
import { describe, it, expect, afterAll } from 'vitest';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('catalog in the database', async () => {
  const { db, pool } = hasDb ? await import('@/lib/db') : {};
  const { importCatalog } = hasDb ? await import('@/db/import-catalog') : {};
  const catalog = hasDb ? await import('@/services/catalog') : {};
  afterAll(() => pool?.end());

  it('re-importing the starter catalog adds nothing and changes nothing', async () => {
    const r = await importCatalog(db);
    expect(r.added).toBe(0);
    expect(r.total).toBeGreaterThanOrEqual(273);
    expect(r.pairs).toBeGreaterThanOrEqual(14);
  });

  it('loads every title with genres and a slug', async () => {
    const titles = await catalog.allTitles();
    expect(titles.length).toBeGreaterThanOrEqual(273);
    for (const t of titles) {
      expect(t.slug).toMatch(/^[a-z0-9-]+$/);
      expect(t.genres.length).toBeGreaterThan(0);
    }
  });

  it('typo-tolerant search ranks the right titles first', async () => {
    expect((await catalog.searchTitles('hary poter')).map((t) => t.title)).toEqual(
      expect.arrayContaining(['Harry Potter and the Sorcerer’s Stone'.replace('’', "'")]),
    );
    expect((await catalog.searchTitles('silent patint'))[0].title).toBe('The Silent Patient');
    expect((await catalog.searchTitles('sherlok'))[0].title).toBe('Sherlock');
    const kings = await catalog.searchTitles('stephen king', { limit: 20 });
    expect(kings.length).toBeGreaterThanOrEqual(4); // It, The Shining, Pet Sematary, Carrie
    expect(kings.every((t) => t.creator === 'Stephen King' || /stephen|king/i.test(t.title))).toBe(true);
    expect(await catalog.searchTitles('dune', { type: 'MOVIE' })).toEqual([
      expect.objectContaining({ title: 'Dune: Part Two' }),
    ]);
    expect(await catalog.searchTitles('   ')).toEqual([]);
  });

  it('title detail links books and adaptations both ways', async () => {
    const book = await catalog.getTitleDetail('gone-girl-book');
    expect(book.adaptations.map((a) => a.slug)).toContain('gone-girl-movie');
    const film = await catalog.getTitleDetail('gone-girl-movie');
    expect(film.basedOn.map((b) => b.slug)).toContain('gone-girl-book');
  });

  it('similar titles never include the title itself', async () => {
    const t = await catalog.getTitleBySlug('the-silent-patient');
    const sims = await catalog.similarTitles(t);
    expect(sims).toHaveLength(6);
    expect(sims.map((s) => s.id)).not.toContain(t.id);
  });
});
