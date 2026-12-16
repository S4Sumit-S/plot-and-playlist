// Imports the starter catalog (data/catalog.json) into the database.
// Idempotent: titles already imported (matched by source_key) are left untouched,
// so edits made in the admin area are never overwritten.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inArray } from 'drizzle-orm';
import * as schema from './schema.js';
import { slugify, uniqueSlug } from './slug.js';

const TYPE = { Book: 'BOOK', Movie: 'MOVIE', Series: 'SERIES' };

// Same matching the original site used to pair books with their screen adaptations.
const pairKey = (s) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/&| and /g, ' ')
    .replace(/^the /, '')
    .replace(/[^a-z0-9]/g, '');
const displayTitle = (t) => t.replace(/\s*\((Film|Series)\)\s*$/, '').trim();

export function loadStarterCatalog() {
  return JSON.parse(readFileSync(fileURLToPath(new URL('../data/catalog.json', import.meta.url)), 'utf8'));
}

export async function importCatalog(db) {
  const items = loadStarterCatalog();

  const genreRows = await db.select().from(schema.genres);
  const genreId = Object.fromEntries(genreRows.map((g) => [g.slug, g.id]));

  const existing = await db
    .select({ id: schema.titles.id, slug: schema.titles.slug, sourceKey: schema.titles.sourceKey })
    .from(schema.titles);
  const bySource = new Map(existing.filter((r) => r.sourceKey).map((r) => [r.sourceKey, r.id]));
  const taken = new Set(existing.map((r) => r.slug));

  // Titles that share a name across types get a type suffix: it-book / it-movie
  const nameCount = {};
  for (const t of items) {
    const b = slugify(displayTitle(t.title));
    nameCount[b] = (nameCount[b] || 0) + 1;
  }

  const order = new Map(items.map((t, i) => [t.id, items.length - i]));
  const fresh = items.filter((t) => !bySource.has(t.id));
  const rows = fresh.map((t) => {
    const base = slugify(displayTitle(t.title));
    return {
      sourceKey: t.id,
      slug: uniqueSlug(nameCount[base] > 1 ? `${base}-${t.type.toLowerCase()}` : base, taken),
      type: TYPE[t.type],
      title: displayTitle(t.title),
      creator: t.creator,
      year: t.year ?? null,
      baseRating: t.rating,
      popularity: order.get(t.id), // keeps the curated starter order
      coverColors: t.colors,
      coverFont: t.font,
      coverMotif: t.motif,
    };
  });

  let inserted = [];
  for (let i = 0; i < rows.length; i += 100) {
    inserted = inserted.concat(
      await db
        .insert(schema.titles)
        .values(rows.slice(i, i + 100))
        .onConflictDoNothing()
        .returning({ id: schema.titles.id, sourceKey: schema.titles.sourceKey }),
    );
  }
  for (const r of inserted) bySource.set(r.sourceKey, r.id);

  // Genres for newly imported titles (first genre is the primary one)
  const links = [];
  for (const t of fresh) {
    const id = bySource.get(t.id);
    if (!id) continue;
    t.genres.forEach(
      (g, i) => genreId[g] && links.push({ titleId: id, genreId: genreId[g], isPrimary: i === 0 }),
    );
  }
  for (let i = 0; i < links.length; i += 500)
    await db
      .insert(schema.titleGenres)
      .values(links.slice(i, i + 500))
      .onConflictDoNothing();

  // Book ↔ screen adaptation pairs
  const screen = new Map();
  for (const t of items)
    if (t.type !== 'Book' && !screen.has(pairKey(t.title))) screen.set(pairKey(t.title), t);
  const pairs = items
    .filter((t) => t.type === 'Book' && screen.has(pairKey(t.title)))
    .map((b) => ({
      sourceId: bySource.get(b.id),
      adaptationId: bySource.get(screen.get(pairKey(b.title)).id),
    }))
    .filter((p) => p.sourceId && p.adaptationId);
  if (pairs.length) await db.insert(schema.titleLinks).values(pairs).onConflictDoNothing();

  const total = await db.$count(schema.titles);
  const linkCount = await db.$count(
    schema.titleLinks,
    inArray(
      schema.titleLinks.sourceId,
      pairs.map((p) => p.sourceId),
    ),
  );
  return { added: inserted.length, total, pairs: linkCount };
}
