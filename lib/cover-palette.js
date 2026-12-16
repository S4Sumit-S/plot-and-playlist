// Colour pairs, fonts and emblems for designed covers, by genre.
export const PALETTES = {
  romance: [
    ['#f6c6d2', '#e17a98'],
    ['#f9d6dc', '#c85a7a'],
    ['#efe2c8', '#c8a97d'],
    ['#ffd9c9', '#e0786a'],
    ['#6a1a2a', '#2a0a12'],
  ],
  thriller: [
    ['#2a3540', '#0f141a'],
    ['#1a1a1a', '#3a0a10'],
    ['#3a4a5a', '#121a22'],
    ['#c8a040', '#3a2a10'],
  ],
  horror: [
    ['#1d2a33', '#0b1115'],
    ['#151515', '#2b0b0b'],
    ['#2a1a1a', '#000000'],
    ['#1f3324', '#3d1418'],
  ],
  mystery: [
    ['#3a3a26', '#141408'],
    ['#2b2b2b', '#5a1a1a'],
    ['#2a3036', '#0c0f12'],
    ['#f2c94c', '#c6862b'],
  ],
  fantasy: [
    ['#3a1a4a', '#0f0a1a'],
    ['#2c4a2a', '#14240f'],
    ['#d8a040', '#7a3a10'],
    ['#1a2a4a', '#4a1a5a'],
  ],
  scifi: [
    ['#0f2340', '#05080f'],
    ['#0a0f1f', '#2a3a5a'],
    ['#1f8a9a', '#0a2a3a'],
    ['#e09a3e', '#7a3510'],
  ],
  drama: [
    ['#1f4d33', '#0d2b1c'],
    ['#d8b080', '#8a5a30'],
    ['#2a4a6a', '#0c1a28'],
    ['#7a2a1a', '#2a0c08'],
  ],
  classics: [
    ['#5a1420', '#1a080a'],
    ['#1e3a2a', '#0a1a10'],
    ['#efe2c8', '#c8a97d'],
    ['#1a2a48', '#080c18'],
  ],
  nonfiction: [
    ['#efe6d3', '#cbb894'],
    ['#dfe8ea', '#9ab0b8'],
    ['#e8e0d4', '#b0a090'],
    ['#2f6f68', '#123a36'],
  ],
  comedy: [
    ['#f2c94c', '#c6862b'],
    ['#7fc6c9', '#f2a7a0'],
    ['#e85a4f', '#a8302a'],
    ['#6a7fd8', '#2a3a8a'],
  ],
  documentary: [
    ['#1f5a3a', '#0a2a1a'],
    ['#0c3a4a', '#041820'],
    ['#c8913a', '#6a3a10'],
  ],
  action: [
    ['#c87a3a', '#3a2010'],
    ['#e2782a', '#5a1a08'],
    ['#1a2a3a', '#05080c'],
    ['#8a1a1a', '#1a0505'],
  ],
};
export const MOTIFS = {
  romance: ['heart', 'rose'],
  thriller: ['eyeoff', 'finger', 'key', 'bolt'],
  horror: ['ghost', 'house', 'moon'],
  mystery: ['search', 'key'],
  fantasy: ['sparkle', 'compass', 'crown', 'star'],
  scifi: ['planet', 'bolt', 'star'],
  drama: ['mask', 'tear', 'crown'],
  classics: ['book', 'rose', 'crown'],
  nonfiction: ['globe', 'brain', 'book', 'star'],
  comedy: ['laugh', 'coffee', 'heart'],
  documentary: ['globe', 'compass', 'tear'],
  action: ['bolt', 'swords', 'car'],
};
export const FONTS = [
  ['f-serif', 'Classic serif'],
  ['f-dm', 'Display serif'],
  ['f-osw', 'Bold capitals'],
  ['f-ital', 'Italic'],
];
export const ALL_MOTIFS = [...new Set(Object.values(MOTIFS).flat())].sort();

const hash = (s) => {
  let x = 7;
  for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x;
};

/** A designed cover style that is stable for a given title. */
// The newer genres borrow the cover look of a close older genre.
const COVER_PARENT = {
  'psychological-thriller': 'thriller',
  'psychological-horror': 'horror',
  gore: 'horror',
  'young-adult': 'romance',
  'graphic-novels': 'comedy',
  'self-help': 'nonfiction',
  animation: 'fantasy',
  historical: 'classics',
  family: 'comedy',
  superhero: 'action',
  indian: 'drama',
};

export function designFor(title, rawGenre) {
  const genre = COVER_PARENT[rawGenre] || rawGenre;
  const k = hash(title);
  const pal = PALETTES[genre] || PALETTES.drama;
  const mot = MOTIFS[genre] || ['star'];
  return {
    coverColors: pal[k % pal.length],
    coverFont: FONTS[(k >>> 3) % 4][0],
    coverMotif: mot[(k >>> 5) % mot.length],
  };
}

// TMDB genre ids → our genres (used to pre-select a genre when importing)
const TMDB_GENRES = {
  10749: 'romance',
  35: 'comedy',
  53: 'thriller',
  27: 'horror',
  9648: 'mystery',
  80: 'mystery',
  14: 'fantasy',
  878: 'scifi',
  10765: 'fantasy',
  18: 'drama',
  99: 'documentary',
  28: 'action',
  12: 'action',
  10759: 'action',
};
export const guessGenre = (tmdbGenreIds = [], fallback = 'drama') =>
  tmdbGenreIds.map((g) => TMDB_GENRES[g]).find(Boolean) || fallback;

// Genre names used by TVmaze and OMDb → ours
const NAMED = {
  romance: 'romance',
  comedy: 'comedy',
  thriller: 'thriller',
  espionage: 'thriller',
  horror: 'horror',
  supernatural: 'horror',
  mystery: 'mystery',
  crime: 'mystery',
  fantasy: 'fantasy',
  'science-fiction': 'scifi',
  'sci-fi': 'scifi',
  drama: 'drama',
  action: 'action',
  adventure: 'action',
  documentary: 'documentary',
  anime: 'animation',
  animation: 'animation',
  family: 'family',
  children: 'family',
  history: 'historical',
  war: 'historical',
};
export const guessGenreFromNames = (names = [], fallback = 'drama') =>
  names.map((n) => NAMED[String(n).toLowerCase()]).find(Boolean) || fallback;
