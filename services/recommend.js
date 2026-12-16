// "For You" recommendations. A simple, explainable taste model:
//   - Story Vibe answers say which genres, formats and moods you like
//   - what you finish, rate and favourite adds (or removes) weight for each genre and format
//   - titles are scored on how well they match, how well rated they are, and your recommendation style
// Titles already on your shelves or rated are never recommended.
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { cleanAnswers } from '@/lib/quiz';
import { getCatalog, adaptationPairs, GENRE_LABELS } from './catalog';

const EXPAND = {
  romance: ['romance'],
  thriller: ['thriller'],
  horror: ['horror'],
  mystery: ['mystery'],
  fantasy: ['fantasy', 'scifi'],
  drama: ['drama'],
  comedy: ['comedy'],
  nonfiction: ['nonfiction', 'documentary'],
};
const MOOD = {
  cozy: ['comedy', 'romance'],
  edge: ['thriller', 'mystery', 'action'],
  cry: ['drama', 'romance'],
  laugh: ['comedy'],
  think: ['scifi', 'nonfiction', 'documentary', 'mystery'],
  escape: ['fantasy', 'scifi', 'action'],
  spooked: ['horror'],
  swoon: ['romance'],
};
const STYLE = {
  fast: ['thriller', 'action'],
  slow: ['drama', 'romance'],
  character: ['drama'],
  world: ['fantasy', 'scifi'],
  dialogue: ['comedy'],
  true: ['nonfiction', 'documentary'],
  nonlinear: ['mystery', 'scifi'],
};
const LOVE = {
  enemies: ['romance'],
  family: ['drama', 'comedy', 'fantasy'],
  unreliable: ['thriller', 'mystery'],
  academia: ['mystery', 'classics', 'thriller'],
  heroines: ['action', 'fantasy'],
  heist: ['action', 'thriller'],
  secondchance: ['romance', 'drama'],
};

const add = (map, key, w) => map.set(key, (map.get(key) || 0) + w);

/** Small repeatable random number 0–1 from a string (keeps picks stable for a day). */
function rand(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 2246822507);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Turns quiz answers into genre and type weights. */
export function tasteFromAnswers(raw) {
  const a = cleanAnswers(raw);
  const genres = new Map();
  const types = new Map();
  for (const g of a.genres) for (const x of EXPAND[g]) add(genres, x, 3);
  for (const m of a.mood) for (const x of MOOD[m]) add(genres, x, 1);
  for (const s of a.style) for (const x of STYLE[s] || []) add(genres, x, 0.75);
  for (const l of a.love) for (const x of LOVE[l] || []) add(genres, x, 0.75);
  for (const f of a.format) {
    if (['Book', 'Movie', 'Series'].includes(f)) add(types, f, 1);
    if (f === 'audio') add(types, 'Book', 0.5);
    if (f === 'short') add(types, 'Movie', 0.5);
    if (f === 'ensemble') add(types, 'Series', 0.5);
  }
  if (a.style.includes('ensemble')) add(types, 'Series', 0.3);
  return { genres, types, rec: new Set(a.rec), love: new Set(a.love), answers: a };
}

/** Everything we know about a member's taste. */
export async function buildTaste(userId) {
  // Everything at once: one round trip to the database instead of four in a row.
  const [[quizRow], { byId }, shelves, ratings] = await Promise.all([
    db.select().from(schema.quizProfiles).where(eq(schema.quizProfiles.userId, userId)),
    getCatalog(),
    db.select().from(schema.shelfItems).where(eq(schema.shelfItems.userId, userId)),
    db
      .select({
        titleId: schema.reviews.titleId,
        rating: schema.reviews.rating,
        at: schema.reviews.updatedAt,
      })
      .from(schema.reviews)
      .where(eq(schema.reviews.userId, userId)),
  ]);
  const taste = tasteFromAnswers(quizRow?.answers);
  taste.hasQuiz = Boolean(quizRow);
  taste.seen = new Set([...shelves.map((s) => s.titleId), ...ratings.map((r) => r.titleId)]);
  const rated = new Map(ratings.map((r) => [r.titleId, r.rating]));
  const loved = [];
  for (const s of shelves) {
    const t = byId.get(s.titleId);
    if (!t) continue;
    const w = { FINISHED: 1.5, IN_PROGRESS: 1.2, WANT: 0.5, DROPPED: -1 }[s.status] + (s.favourite ? 2 : 0);
    for (const g of t.genres) add(taste.genres, g, w);
    add(taste.types, t.type, w > 0 ? 0.4 : 0);
    if (s.favourite) loved.push({ t, at: s.updatedAt, strength: 2 });
  }
  for (const r of ratings) {
    const t = byId.get(r.titleId);
    if (!t) continue;
    for (const g of t.genres) add(taste.genres, g, (r.rating - 3) * 1.2);
    if (r.rating >= 4) loved.push({ t, at: r.at, strength: r.rating - 3 });
  }
  // Most recent, strongest favourites first; one entry per title
  const seenLoved = new Set();
  taste.loved = loved
    .sort((x, y) => y.strength - x.strength || y.at - x.at)
    .filter(({ t }) => !seenLoved.has(t.id) && seenLoved.add(t.id))
    .map((x) => x.t);
  taste.rated = rated;
  taste.signals = taste.seen.size + (taste.hasQuiz ? 3 : 0);
  return taste;
}

/** Scores every unseen title against a taste. Returns [{ title, score, reason }] best first. */
export async function scoreTitles(taste, { seed = 'x', type, limit = 24 } = {}) {
  const { titles: all } = await getCatalog();
  const adapted = taste.love?.has('adapt')
    ? new Set((await adaptationPairs()).flatMap(([b, sc]) => [b.id, sc.id]))
    : null;
  const maxG = Math.max(1, ...taste.genres.values());
  const maxT = Math.max(1, ...taste.types.values());
  const maxPop = Math.max(1, ...all.map((t) => t.popularity || 0));
  const year = new Date().getFullYear();
  const rec = taste.rec || new Set();
  const jitterW = rec.has('surprise') ? 0.3 : 0.06;

  const out = [];
  for (const t of all) {
    if (taste.seen?.has(t.id) || (type && t.type !== type)) continue;
    let best = null;
    let affinity = 0;
    for (const g of t.genres) {
      const w = taste.genres.get(g) || 0;
      affinity += w;
      if (w > 0 && (!best || w > best.w)) best = { g, w };
    }
    affinity = Math.max(-1, affinity / (maxG * Math.max(1, Math.sqrt(t.genres.length))));
    const typeFit = taste.types.size ? (taste.types.get(t.type) || 0) / maxT : 0.5;
    const quality = t.rating / (t.type === 'Book' ? 5 : 10);
    const pop = (t.popularity || 0) / maxPop;
    let s = 0.55 * affinity + 0.25 * quality + 0.15 * typeFit;
    if (rec.has('popular')) s += 0.12 * pop;
    if (rec.has('gems')) s += 0.12 * (1 - pop) * quality;
    if (rec.has('classics') && (t.genres.includes('classics') || (t.year && t.year < 1990))) s += 0.12;
    if (rec.has('new') && t.year && t.year >= year - 5) s += 0.12;
    if (adapted?.has(t.id)) s += 0.08;
    s += jitterW * rand(`${seed}:${t.id}`);
    // Prefer the title's main genre when it matches, so reasons vary; add a twist for special cases.
    const main = (taste.genres.get(t.genres[0]) || 0) > 0 ? t.genres[0] : best?.g;
    const g = GENRE_LABELS[main] || main;
    let reason = g ? `Because you like ${g}` : 'Highly rated';
    if (adapted?.has(t.id)) reason = 'A book-to-screen story';
    else if (g && rec.has('gems') && pop < 0.45 && quality >= 0.8) reason = `A hidden gem in ${g}`;
    else if (g && quality >= 0.88) reason = `Top-rated ${g}`;
    else if (g && rec.has('new') && t.year >= year - 5) reason = `New in ${g}`;
    out.push({ title: t, score: s, reason });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

const today = () => new Date().toISOString().slice(0, 10);

/** Picks for a member. */
export async function recommendFor(userId, { limit = 24, type } = {}) {
  const taste = await buildTaste(userId);
  return { taste, picks: await scoreTitles(taste, { seed: `${userId}:${today()}`, limit, type }) };
}

/** Picks straight from quiz answers (used on the quiz results, also for visitors without an account). */
export async function recommendFromAnswers(answers, { limit = 12, exclude = new Set() } = {}) {
  const taste = tasteFromAnswers(answers);
  taste.seen = exclude;
  return scoreTitles(taste, { seed: `quiz:${today()}`, limit });
}

/** "Because you loved X" rows: titles that share genres or a creator with your favourites. */
export async function becauseYouLoved(taste, { rows = 3, per = 12 } = {}) {
  const { titles: all } = await getCatalog();
  const result = [];
  const used = new Set();
  for (const src of taste.loved.slice(0, rows)) {
    const scored = all
      .filter((t) => t.id !== src.id && !taste.seen.has(t.id) && !used.has(t.id))
      .map((t) => {
        const shared = t.genres.filter((g) => src.genres.includes(g)).length;
        const sameCreator = t.creator && t.creator === src.creator ? 1.5 : 0;
        return { t, s: shared + sameCreator + 0.5 * (t.rating / (t.type === 'Book' ? 5 : 10)) };
      })
      .filter((x) => x.s >= 1.4)
      .sort((a, b) => b.s - a.s)
      .slice(0, per)
      .map((x) => x.t);
    scored.slice(0, 4).forEach((t) => used.add(t.id));
    if (scored.length >= 3) result.push({ source: src, items: scored });
  }
  return result;
}
