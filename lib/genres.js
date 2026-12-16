// Genre pages: which genres each section shows, their scenes, colours and descriptions.
// Every genre uses the same layout; only these values change.

export const SECTIONS = {
  books: {
    label: 'Books',
    noun: 'reads',
    types: ['Book'],
    defaultGenre: 'romance',
    genres: [
      ['romance', 'Romance'],
      ['indian', 'Indian Writing'],
      ['thriller', 'Thriller'],
      ['psychological-thriller', 'Psychological Thriller'],
      ['horror', 'Horror'],
      ['psychological-horror', 'Psychological Horror'],
      ['gore', 'Gore'],
      ['mystery', 'Mystery & Crime'],
      ['fantasy', 'Fantasy'],
      ['scifi', 'Sci-Fi'],
      ['young-adult', 'Young Adult'],
      ['drama', 'Drama'],
      ['classics', 'Classics'],
      ['graphic-novels', 'Graphic Novels & Manga'],
      ['nonfiction', 'Non-Fiction'],
      ['self-help', 'Self-Help'],
      ['comedy', 'Comedy'],
    ],
  },
  movies: {
    label: 'Movies & Series',
    noun: 'titles',
    types: ['Movie', 'Series'],
    defaultGenre: 'romance',
    genres: [
      ['romance', 'Rom-Com'],
      ['thriller', 'Thriller'],
      ['psychological-thriller', 'Psychological Thriller'],
      ['horror', 'Horror'],
      ['psychological-horror', 'Psychological Horror'],
      ['gore', 'Gore'],
      ['mystery', 'Mystery & Crime'],
      ['action', 'Action & Adventure'],
      ['superhero', 'Superhero'],
      ['fantasy', 'Fantasy'],
      ['scifi', 'Sci-Fi'],
      ['animation', 'Animation & Anime'],
      ['family', 'Family & Kids'],
      ['historical', 'Historical & War'],
      ['drama', 'Drama'],
      ['documentary', 'Documentary'],
      ['comedy', 'Comedy'],
    ],
  },
};

/** Genres a tab includes (each tab is exactly one genre). */
export const genreKeys = (section, genre) => [genre];

/** Scene + colour theme per genre. */
export const THEMES = {
  'psychological-thriller': {
    img: 'psych-thriller.jpg',
    dark: true,
    base: '#071417',
    baseRgb: '7,20,23',
    text: '#eaf6f4',
    sub: '#9fb9b7',
    accent: '#5fd3c4',
    selected: '#1f8f82',
    pill: '#132629',
    pillLine: '#23393c',
    card: '#0d1c1f',
    cardLine: '#1f3336',
    flourish: 'eyeoff',
  },
  'psychological-horror': {
    img: 'psych-horror.jpg',
    dark: true,
    base: '#0f120a',
    baseRgb: '15,18,10',
    text: '#eef2df',
    sub: '#adb593',
    accent: '#c5e07a',
    selected: '#6f8a26',
    pill: '#1e2414',
    pillLine: '#2f3720',
    card: '#151a0e',
    cardLine: '#29301c',
    flourish: 'brain',
  },
  gore: {
    img: 'gore.jpg',
    dark: true,
    base: '#0e0304',
    baseRgb: '14,3,4',
    text: '#f6e7e7',
    sub: '#c0a1a1',
    accent: '#ff4d4d',
    selected: '#b3131c',
    pill: '#2a0b0d',
    pillLine: '#3f1316',
    card: '#1a0607',
    cardLine: '#36100f',
    flourish: 'claw',
  },
  'young-adult': {
    img: 'young-adult.jpg',
    imgNight: 'young-adult-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#f6efff',
    baseRgb: '246,239,255',
    text: '#2c1f45',
    sub: '#62557e',
    accent: '#8b4fe0',
    selected: '#7a3fd4',
    pill: '#ffffff',
    pillLine: '#e2d4f7',
    card: '#ffffff',
    cardLine: '#e6dbf7',
    flourish: 'school',
  },
  'graphic-novels': {
    img: 'graphic-novels.jpg',
    imgNight: 'graphic-novels-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#fff8dc',
    baseRgb: '255,248,220',
    text: '#1d1a12',
    sub: '#5c553f',
    accent: '#e0312b',
    selected: '#1f2a44',
    pill: '#ffffff',
    pillLine: '#efe0a6',
    card: '#ffffff',
    cardLine: '#efe3b3',
    flourish: 'msg',
  },
  'self-help': {
    img: 'self-help.jpg',
    imgNight: 'self-help-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#fbf3e8',
    baseRgb: '251,243,232',
    text: '#2e2a20',
    sub: '#6b6250',
    accent: '#d9822b',
    selected: '#3f7d5c',
    pill: '#ffffff',
    pillLine: '#eadcc5',
    card: '#ffffff',
    cardLine: '#ece1cf',
    flourish: 'trend',
  },
  animation: {
    img: 'animation.jpg',
    imgNight: 'animation-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#eaf6ff',
    baseRgb: '234,246,255',
    text: '#14304a',
    sub: '#4d6a84',
    accent: '#ff7a3d',
    selected: '#2f7fd6',
    pill: '#ffffff',
    pillLine: '#cfe3f5',
    card: '#ffffff',
    cardLine: '#d6e8f7',
    flourish: 'sparkle',
  },
  historical: {
    img: 'historical.jpg',
    dark: true,
    base: '#14110b',
    baseRgb: '20,17,11',
    text: '#f1e9d6',
    sub: '#bfb398',
    accent: '#d6b26a',
    selected: '#7a6230',
    pill: '#241f15',
    pillLine: '#383021',
    card: '#1b170f',
    cardLine: '#332b1d',
    flourish: 'swords',
  },
  family: {
    img: 'family.jpg',
    imgNight: 'family-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#fff4e6',
    baseRgb: '255,244,230',
    text: '#3a2a1a',
    sub: '#735e48',
    accent: '#f08a24',
    selected: '#e06c1c',
    pill: '#ffffff',
    pillLine: '#f2dcbf',
    card: '#ffffff',
    cardLine: '#f3e1c9',
    flourish: 'house',
  },
  indian: {
    img: 'indian.jpg',
    imgBooks: 'indian-books.jpg', // the Books page gets a bookstall instead of a cinema
    dark: true,
    base: '#1c0614',
    baseRgb: '28,6,20',
    text: '#fff1e6',
    sub: '#e0b9c4',
    accent: '#ffb02e',
    selected: '#d6336c',
    pill: '#33102a',
    pillLine: '#4b1a3c',
    card: '#26091d',
    cardLine: '#431634',
    flourish: 'sparkle',
  },
  superhero: {
    img: 'superhero.jpg',
    dark: true,
    base: '#070b1c',
    baseRgb: '7,11,28',
    text: '#eef1ff',
    sub: '#a3abcf',
    accent: '#ffcc33',
    selected: '#c8231f',
    pill: '#141a33',
    pillLine: '#232b4d',
    card: '#0d1226',
    cardLine: '#20284a',
    flourish: 'bolt',
  },
  horror: {
    img: 'horror.jpg',
    dark: true,
    base: '#0d1419',
    baseRgb: '13,20,25',
    text: '#f1e9ea',
    sub: '#aeb6bc',
    accent: '#e8394f',
    selected: '#b3192f',
    pill: '#2a3036',
    pillLine: '#3a4248',
    card: '#141a1f',
    cardLine: '#2a3238',
    flourish: 'claw',
  },
  romance: {
    img: 'romcom.jpg',
    imgNight: 'romcom-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#f9e1e3',
    baseRgb: '249,225,227',
    text: '#2b1118',
    sub: '#6a4a52',
    accent: '#c2284a',
    selected: '#a8173a',
    pill: '#ffffff',
    pillLine: '#f0cdd3',
    card: '#ffffff',
    cardLine: '#f0d4d8',
    flourish: 'heart',
  },
  thriller: {
    img: 'thriller.jpg',
    dark: true,
    base: '#0a121a',
    baseRgb: '10,18,26',
    text: '#eef2f5',
    sub: '#a9b6c1',
    accent: '#f0a845',
    selected: '#b8701a',
    pill: '#1c2833',
    pillLine: '#2c3a46',
    card: '#111b24',
    cardLine: '#24323e',
    flourish: 'bolt',
  },
  mystery: {
    img: 'mystery.jpg',
    dark: true,
    base: '#10150f',
    baseRgb: '16,21,15',
    text: '#efeee6',
    sub: '#b9bcae',
    accent: '#e2bd5c',
    selected: '#957220',
    pill: '#232a22',
    pillLine: '#353d33',
    card: '#171d16',
    cardLine: '#2a3228',
    flourish: 'search',
  },
  fantasy: {
    img: 'fantasy.jpg',
    dark: true,
    base: '#0f0b24',
    baseRgb: '15,11,36',
    text: '#f1edff',
    sub: '#bdb3e0',
    accent: '#c3a6ff',
    selected: '#6b4fc8',
    pill: '#221a44',
    pillLine: '#33295e',
    card: '#18122f',
    cardLine: '#2c2450',
    flourish: 'sparkle',
  },
  scifi: {
    img: 'scifi.jpg',
    dark: true,
    base: '#03060e',
    baseRgb: '3,6,14',
    text: '#e8f6fb',
    sub: '#a2bcc7',
    accent: '#55dcef',
    selected: '#0f7f92',
    pill: '#0f1a28',
    pillLine: '#1d2d40',
    card: '#0a1220',
    cardLine: '#1a2a3c',
    flourish: 'planet',
  },
  drama: {
    img: 'drama.jpg',
    dark: true,
    base: '#120408',
    baseRgb: '18,4,8',
    text: '#f6e9ea',
    sub: '#c9adb1',
    accent: '#eab454',
    selected: '#9c1530',
    pill: '#2a0e15',
    pillLine: '#3e1820',
    card: '#1c080e',
    cardLine: '#381620',
    flourish: 'mask',
  },
  classics: {
    img: 'classics.jpg',
    dark: true,
    base: '#170d07',
    baseRgb: '23,13,7',
    text: '#f5ebe0',
    sub: '#c9b6a3',
    accent: '#e8a65e',
    selected: '#8e4f1c',
    pill: '#2a1a10',
    pillLine: '#3e2a1c',
    card: '#1f130b',
    cardLine: '#3a2616',
    flourish: 'crown',
  },
  nonfiction: {
    img: 'nonfiction.jpg',
    imgNight: 'nonfiction-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#f2ede3',
    baseRgb: '242,237,227',
    text: '#1f2b28',
    sub: '#55625d',
    accent: '#2f6f68',
    selected: '#2f6f68',
    pill: '#ffffff',
    pillLine: '#d9d2c2',
    card: '#ffffff',
    cardLine: '#e2dccd',
    flourish: 'globe',
  },
  comedy: {
    img: 'comedy.jpg',
    imgNight: 'comedy-night.jpg', // dark-mode version of the banner
    dark: false,
    base: '#fff1df',
    baseRgb: '255,241,223',
    text: '#3a2418',
    sub: '#6f5040',
    accent: '#e0563a',
    selected: '#d64a2e',
    pill: '#ffffff',
    pillLine: '#f3d4b8',
    card: '#ffffff',
    cardLine: '#f3dcc4',
    flourish: 'laugh',
  },
};

/** Genres without their own scene borrow one. */
const BORROW = { documentary: 'nonfiction', action: 'thriller' };
export const themeFor = (genre) => THEMES[BORROW[genre] || genre] || THEMES.romance;

/**
 * Night versions of the light genre themes, used when the site is in dark mode (the dark genre
 * themes are already night-time). Same hue and accent family, on a deep tinted background.
 */
const NIGHT = {
  'young-adult': [
    '#140d22',
    '20,13,34',
    '#efe7ff',
    '#b3a6cf',
    '#b98bff',
    '#7a3fd4',
    '#1f1633',
    '#33284d',
    '#1a1229',
    '#2e2445',
  ],
  'graphic-novels': [
    '#15130b',
    '21,19,11',
    '#fbf3d6',
    '#c2b88f',
    '#ff6a5f',
    '#c2342d',
    '#221e12',
    '#3a3420',
    '#1b180e',
    '#332d1b',
  ],
  'self-help': [
    '#15120c',
    '21,18,12',
    '#f5ecdd',
    '#bfb196',
    '#f0a24f',
    '#3f7d5c',
    '#221d14',
    '#3a3122',
    '#1b1710',
    '#322a1d',
  ],
  animation: [
    '#0b1622',
    '11,22,34',
    '#e4f1fd',
    '#9fb7cc',
    '#ff9a66',
    '#2f7fd6',
    '#13233a',
    '#213750',
    '#0f1c2b',
    '#1f3247',
  ],
  family: [
    '#17100a',
    '23,16,10',
    '#fbeedd',
    '#c7ab8e',
    '#ffa04d',
    '#d0611a',
    '#241a10',
    '#3d2c1b',
    '#1c140c',
    '#35271a',
  ],
  romance: [
    '#1c0a10',
    '28,10,16',
    '#fae6ea',
    '#c79ea8',
    '#f2708a',
    '#c2284a',
    '#2c121b',
    '#47202c',
    '#230d15',
    '#3e1b26',
  ],
  nonfiction: [
    '#0e1513',
    '14,21,19',
    '#e6efec',
    '#9fb3ad',
    '#5cc2b5',
    '#2f6f68',
    '#17221f',
    '#26352f',
    '#121b18',
    '#22302b',
  ],
  comedy: [
    '#1a0f09',
    '26,15,9',
    '#fbe9dc',
    '#c9a894',
    '#ff7b5c',
    '#d64a2e',
    '#281810',
    '#42281b',
    '#20130c',
    '#3a2418',
  ],
};
const VARS = ['--b', '--brgb', '--t', '--sub', '--acc', '--on', '--pill', '--pline', '--card', '--cline'];

/** The banner picture for a genre page, by day and (for light themes) by night. */
export function bannerVars(genre, books = false) {
  const t = themeFor(genre);
  const day = (books && t.imgBooks) || t.img;
  return { '--img-d': `url(/img/${day})`, '--img-n': `url(/img/${t.imgNight || day})` };
}

/** The CSS variables a genre-themed page sets (with the night versions for dark mode). */
export function themeVars(genre) {
  const t = themeFor(genre);
  const key = Object.keys(THEMES).find((k) => THEMES[k] === t);
  const day = [
    t.base,
    t.baseRgb,
    t.text,
    t.sub,
    t.accent,
    t.selected,
    t.pill,
    t.pillLine,
    t.card,
    t.cardLine,
  ];
  // Day values go in --x-d and night values in --x-n; the stylesheet picks which one becomes --x
  // (an inline --x would beat the stylesheet, so it can't be set here directly).
  const night = (!t.dark && NIGHT[key]) || day;
  const style = {};
  VARS.forEach((v, i) => {
    style[`${v}-d`] = day[i];
    style[`${v}-n`] = night[i];
  });
  return style;
}

export const DESCRIPTIONS = {
  horror: {
    books: 'Chilling reads, eerie worlds, and stories that stay with you long after the last page.',
    movies: 'Things that go bump in the night — best watched with the lights on.',
  },
  romance: {
    books: 'Swoony romances, slow burns and love stories worth staying up for.',
    movies: 'Feel-good stories, messy crushes, and happily-ever-afters (most of the time).',
  },
  thriller: {
    books: 'Rain-slicked streets, dark secrets, and twists you never saw coming.',
    movies: 'Edge-of-your-seat suspense, from slow-burn dread to explosive reveals.',
  },
  'psychological-thriller': {
    books: 'Unreliable narrators, buried secrets and minds you can’t quite trust, least of all your own.',
    movies: 'Mind games, obsession and slow-burn tension where nothing is quite what it seems.',
  },
  'psychological-horror': {
    books: 'Dread that creeps in quietly: haunted minds, warped realities and fear that lingers.',
    movies: 'Unsettling, atmospheric horror that gets under your skin rather than in your face.',
  },
  gore: {
    books: 'Visceral, unflinching horror for strong stomachs. Read at your own risk.',
    movies: 'Slashers, splatter and body horror. Not for the faint-hearted.',
  },
  'young-adult': {
    books: 'First loves, fierce friendships and finding out who you are, one unforgettable year at a time.',
    movies: 'Coming-of-age stories about growing up, standing out and fitting in.',
  },
  'graphic-novels': {
    books: 'Stories told panel by panel, from epic manga sagas to graphic memoirs that hit hard.',
    movies: 'Stories told panel by panel.',
  },
  'self-help': {
    books: 'Better habits, clearer thinking and a little push to become the person you want to be.',
    movies: 'Ideas for living a little better.',
  },
  animation: {
    books: 'Hand-drawn wonders and animated adventures.',
    movies: 'Hand-drawn wonders, stop-motion magic and anime epics, for every age and every mood.',
  },
  historical: {
    books: 'The past, brought vividly to life.',
    movies: 'Battlefields, royal courts and true stories from the pages of history.',
  },
  family: {
    books: 'Stories to share with everyone in the house.',
    movies: 'Cosy, funny and big-hearted picks the whole family can watch together.',
  },
  indian: {
    books:
      'Stories from India and its writers: sweeping family sagas, sharp satire, myths retold and modern love.',
    movies:
      'Bollywood blockbusters, Tamil, Telugu, Malayalam and Kannada gems, and the Indian shows everyone’s talking about.',
  },
  superhero: {
    books: 'Capes, powers and the people behind the masks.',
    movies: 'Capes, powers and impossible odds: heroes, antiheroes and the cities they protect.',
  },
  mystery: {
    books: 'Foggy alleys, sharp sleuths, and puzzles to solve before the final reveal.',
    movies: 'Detectives, red herrings and the satisfying click of a solved case.',
  },
  fantasy: {
    books: 'Magic, myth, and moonlit kingdoms you will never want to leave.',
    movies: 'Dragons, quests and enchanted kingdoms: epic worlds built on magic and myth.',
  },
  scifi: {
    books: 'Distant planets, bold ideas, and the science of what-if.',
    movies: 'Starships, AI and far-off futures: big ideas about where science could take us.',
  },
  drama: {
    books: 'Spotlight stories — emotional, character-driven, and impossible to forget.',
    movies: 'Powerful performances and stories that hit right in the heart.',
  },
  classics: { books: 'Candlelit, timeless stories that shaped everything we read today.' },
  nonfiction: { books: 'True stories, big ideas, and books that change how you see the world.' },
  comedy: {
    books: 'Witty, warm, and laugh-out-loud reads to brighten any day.',
    movies: 'Feel-good, funny and endlessly rewatchable.',
  },
  documentary: { movies: 'Real stories, remarkable people and our wild, wonderful planet.' },
  action: { movies: 'High stakes, big set-pieces and adrenaline by the bucketful.' },
};

/**
 * Movies & Series can be shown as Hollywood (everything not Indian) or Bollywood (titles tagged
 * "indian"). The choice lives in the address (?region=bollywood) so it survives switching genre tabs.
 */
export const REGIONS = [
  ['hollywood', 'Hollywood'],
  ['bollywood', 'Bollywood'],
];
export const regionOf = (value) => (value === 'bollywood' ? 'bollywood' : 'hollywood');
/** "?region=bollywood" (or nothing for Hollywood, the default), for building links. */
export const regionQuery = (region, joiner = '?') =>
  region === 'bollywood' ? `${joiner}region=bollywood` : '';

/**
 * Where a genre's page lives. Pass the title when linking from one: a film or series goes to its
 * Movies & Series tab (with the Bollywood switch on for Indian titles); otherwise Books is preferred.
 */
export function genreHref(genre, title) {
  const screen = title && title.type !== 'Book';
  const desi = screen && title.genres?.includes('indian');
  const onMovies = SECTIONS.movies.genres.some(([g]) => g === genre);
  if (screen && genre === 'indian') return `/movies/${SECTIONS.movies.defaultGenre}?region=bollywood`;
  if (screen && onMovies) return `/movies/${genre}${regionQuery(desi ? 'bollywood' : 'hollywood')}`;
  if (SECTIONS.books.genres.some(([g]) => g === genre)) return `/books/${genre}`;
  if (onMovies) return `/movies/${genre}`;
  return `/movies/${genre}`;
}
