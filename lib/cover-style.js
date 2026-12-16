// Layout rules for the designed (fallback) covers.

export function isLight(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 170;
}

/** Font size that keeps the title inside the cover, based on length and longest word. */
export function coverFontSize(title, font, small) {
  const len = title.length;
  const fs = small ? (len > 24 ? 10 : len > 10 ? 12 : 16) : len > 28 ? 17 : len > 16 ? 22 : len < 6 ? 46 : 30;
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  const cap = Math.floor((small ? 110 : font === 'f-osw' ? 250 : 290) / longest);
  return Math.min(fs, Math.max(cap, small ? 8 : 13));
}
