// The Story Vibe quiz: questions, answer checking and the "vibe" each set of answers adds up to.
// Shared by the quiz page (browser) and the server.

export const QUESTIONS = [
  {
    key: 'genres',
    step: 'Your Genres',
    question: 'What kind of stories do you usually enjoy?',
    options: [
      ['romance', 'Romance & Rom-Com', 'heart'],
      ['thriller', 'Thriller & Psychological', 'finger'],
      ['horror', 'Horror & Supernatural', 'ghost'],
      ['mystery', 'Mystery & Crime', 'search'],
      ['fantasy', 'Fantasy & Sci-Fi', 'planet'],
      ['drama', 'Drama & Emotional', 'mask'],
      ['comedy', 'Comedy & Feel-Good', 'film'],
      ['nonfiction', 'Non-Fiction & Documentaries', 'book'],
    ],
  },
  {
    key: 'mood',
    step: 'Your Mood',
    question: 'How do you want a story to make you feel?',
    options: [
      ['cozy', 'Cosy & Comforting', 'coffee'],
      ['edge', 'On the Edge of My Seat', 'bolt'],
      ['cry', 'Ready for a Good Cry', 'tear'],
      ['laugh', 'Make Me Laugh', 'laugh'],
      ['think', 'Make Me Think', 'brain'],
      ['escape', 'Take Me Somewhere Else', 'compass'],
      ['spooked', 'Spooked After Dark', 'moon'],
      ['swoon', 'Swoon-Worthy', 'rose'],
    ],
  },
  {
    key: 'style',
    step: 'Storytelling Style',
    question: 'Which storytelling style pulls you in?',
    options: [
      ['fast', 'Fast-Paced & Twisty', 'bolt'],
      ['slow', 'Slow Burn', 'clock'],
      ['character', 'Character-Driven', 'users'],
      ['world', 'Big Worlds & Lore', 'globe'],
      ['dialogue', 'Sharp, Witty Dialogue', 'msg'],
      ['ensemble', 'Ensemble Casts', 'layers'],
      ['true', 'Based on True Events', 'book'],
      ['nonlinear', 'Non-Linear Timelines', 'mix'],
    ],
  },
  {
    key: 'format',
    step: 'Your Preferred Format',
    question: 'How do you like your stories?',
    options: [
      ['Book', 'Books', 'book'],
      ['Movie', 'Movies', 'film'],
      ['Series', 'Series', 'tv'],
      ['audio', 'Audiobooks', 'headph'],
      ['short', 'Quick Reads & Watches', 'clock'],
      ['mix', 'A Mix of Everything', 'mix'],
    ],
  },
  {
    key: 'love',
    step: 'What You Love',
    question: 'Which tropes and themes do you love?',
    options: [
      ['enemies', 'Enemies to Lovers', 'swords'],
      ['family', 'Found Family', 'users'],
      ['unreliable', 'Unreliable Narrators', 'eyeoff'],
      ['academia', 'Dark Academia', 'school'],
      ['heroines', 'Strong Heroines', 'crown'],
      ['heist', 'Heists & Capers', 'key'],
      ['secondchance', 'Second Chances', 'heart'],
      ['adapt', 'Book-to-Screen', 'film'],
    ],
  },
  {
    key: 'rec',
    step: 'Recommendation Style',
    question: 'What kind of recommendations do you want?',
    options: [
      ['popular', 'Popular Picks', 'trend'],
      ['gems', 'Hidden Gems', 'sparkle'],
      ['classics', 'Timeless Classics', 'award'],
      ['new', 'New Releases', 'star'],
      ['similar', 'More Like My Favourites', 'heart'],
      ['surprise', 'Surprise Me', 'sparkle'],
    ],
  },
];

const ALLOWED = Object.fromEntries(QUESTIONS.map((q) => [q.key, new Set(q.options.map((o) => o[0]))]));

/** Keeps only known answers: { genres: [...], mood: [...], ... }. */
export function cleanAnswers(raw) {
  const out = {};
  for (const q of QUESTIONS) {
    const list = Array.isArray(raw?.[q.key]) ? raw[q.key] : [];
    out[q.key] = [...new Set(list.filter((v) => typeof v === 'string' && ALLOWED[q.key].has(v)))];
  }
  return out;
}

export const answeredCount = (a) => QUESTIONS.filter((q) => a?.[q.key]?.length).length;

export const optionLabel = (key, value) =>
  QUESTIONS.find((q) => q.key === key)?.options.find((o) => o[0] === value)?.[1];

const NOUN = {
  romance: ['Romantic', 'heart'],
  thriller: ['Thrill-Seeker', 'bolt'],
  horror: ['Ghost Hunter', 'ghost'],
  mystery: ['Sleuth', 'search'],
  fantasy: ['Dreamer', 'planet'],
  drama: ['Heart-Feeler', 'mask'],
  comedy: ['Sunshine Seeker', 'laugh'],
  nonfiction: ['Curious Mind', 'brain'],
};
const ADJ = {
  cozy: 'Cosy',
  edge: 'Restless',
  cry: 'Tender',
  laugh: 'Playful',
  think: 'Thoughtful',
  escape: 'Wandering',
  spooked: 'Midnight',
  swoon: 'Swooning',
};

// How each mood reads in "stories that feel …"
const FEEL = {
  cozy: 'cosy and comforting',
  edge: 'gripping',
  cry: 'moving',
  laugh: 'funny',
  think: 'thought-provoking',
  escape: 'transporting',
  spooked: 'spooky',
  swoon: 'swoon-worthy',
};

const list = (items) => items.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** The name and summary for a set of answers, e.g. "The Cosy Romantic". */
export function storyVibe(raw) {
  const a = cleanAnswers(raw);
  const g = a.genres[0];
  const m = a.mood[0];
  const [noun, icon] = NOUN[g] || ['Story Explorer', 'compass'];
  const adj = ADJ[m];
  const name = `The ${adj ? `${adj} ` : ''}${noun}`;
  const genres = a.genres.map((v) => optionLabel('genres', v));
  const moods = a.mood.map((v) => FEEL[v]);
  const formats = a.format
    .filter((f) => ['Book', 'Movie', 'Series'].includes(f))
    .map((v) => optionLabel('format', v).toLowerCase());
  let summary = genres.length ? `You’re drawn to ${list(genres)}` : 'You like a bit of everything';
  if (moods.length) summary += `, and want stories that feel ${list(moods)}`;
  summary += formats.length ? `. Your sweet spot: ${list(formats)}.` : '.';
  const loves = a.love.map((v) => optionLabel('love', v));
  return { name, icon, summary, loves, answered: answeredCount(a) };
}
