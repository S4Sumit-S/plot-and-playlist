// Cover styles for playlists: a gradient and a line icon. Shared by the server and the create/edit forms.
export const THEMES = [
  {
    key: 'rose',
    label: 'Rose',
    background: 'linear-gradient(110deg,#e2667a,#7a1530 60%,#3a0d1d)',
    art: 'sparkle',
  },
  {
    key: 'sunset',
    label: 'Sunset',
    background: 'linear-gradient(110deg,#c96a3a,#8a2c3a 55%,#5a1a2a)',
    art: 'heart',
  },
  { key: 'ocean', label: 'Ocean', background: 'linear-gradient(110deg,#2a6a7a,#0e3a4a)', art: 'compass' },
  { key: 'coffee', label: 'Coffee', background: 'linear-gradient(110deg,#c8913a,#6a3a10)', art: 'coffee' },
  { key: 'night', label: 'Night', background: 'linear-gradient(110deg,#5a3a8a,#1a1040)', art: 'moon' },
  { key: 'forest', label: 'Forest', background: 'linear-gradient(110deg,#8aa07a,#2f4a34)', art: 'globe' },
  { key: 'noir', label: 'Noir', background: 'linear-gradient(110deg,#33414a,#0c1418)', art: 'ghost' },
  { key: 'blush', label: 'Blush', background: 'linear-gradient(110deg,#f0a6b8,#b04a6a)', art: 'rose' },
  { key: 'gold', label: 'Gold', background: 'linear-gradient(110deg,#8a1a2a,#3a0a14)', art: 'trophy' },
  { key: 'space', label: 'Space', background: 'linear-gradient(110deg,#3a3a9a,#0a0a2a)', art: 'planet' },
];
export const themeByKey = (key) => THEMES.find((t) => t.key === key) || THEMES[0];
/** The theme a playlist's stored background matches, for pre-selecting it in the edit form. */
export const themeFor = (background) => THEMES.find((t) => t.background === background)?.key || null;
