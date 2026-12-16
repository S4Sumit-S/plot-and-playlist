// "Where to read or watch" links. These are plain search links: no API keys, nothing about the
// visitor is sent anywhere, and they open in a new tab. The visitor's country (worked out by Vercel
// from their connection, never stored) only picks the right regional site.

// JustWatch uses its own country paths (mostly the ISO code, but "uk" for Great Britain).
const JUSTWATCH = new Set([
  'us',
  'uk',
  'in',
  'ca',
  'au',
  'nz',
  'ie',
  'de',
  'fr',
  'es',
  'it',
  'nl',
  'be',
  'at',
  'ch',
  'se',
  'no',
  'dk',
  'fi',
  'pt',
  'pl',
  'br',
  'mx',
  'ar',
  'jp',
  'kr',
  'sg',
  'my',
  'ph',
  'id',
  'th',
  'za',
  'ae',
  'sa',
  'tr',
  'hk',
  'tw',
]);
const AMAZON = {
  IN: 'amazon.in',
  GB: 'amazon.co.uk',
  CA: 'amazon.ca',
  AU: 'amazon.com.au',
  DE: 'amazon.de',
  FR: 'amazon.fr',
  ES: 'amazon.es',
  IT: 'amazon.it',
  JP: 'amazon.co.jp',
  AE: 'amazon.ae',
  SG: 'amazon.sg',
  NL: 'amazon.nl',
};

const q = (s) => encodeURIComponent(s.trim());
const first = (creator = '') => creator.split(/ & |, /)[0] || '';

/** Links for one title. `country` is a two-letter code (or empty). */
export function whereTo(title, country = '') {
  const cc = String(country || '').toUpperCase();
  if (title.type === 'Book') {
    const ol = title.openLibraryId || (title.sourceKey?.startsWith('ol:') ? title.sourceKey.slice(3) : null);
    const terms = `${title.title} ${first(title.creator)}`;
    return [
      {
        label: 'Open Library',
        note: 'Borrow free with a library account, or read it if it’s out of copyright',
        icon: 'book',
        href:
          ol && /^OL\d+W$/.test(ol)
            ? `https://openlibrary.org/works/${ol}`
            : `https://openlibrary.org/search?q=${q(terms)}`,
      },
      {
        label: 'Your local library',
        note: 'Find a copy at a library near you (WorldCat)',
        icon: 'pin',
        href: `https://search.worldcat.org/search?q=${q(terms)}`,
      },
      {
        label: 'Amazon & Kindle',
        note: 'Buy a print or Kindle copy',
        icon: 'link',
        href: `https://www.${AMAZON[cc] || 'amazon.com'}/s?k=${q(terms)}&i=stripbooks`,
      },
    ];
  }
  const jw = cc === 'GB' ? 'uk' : cc.toLowerCase();
  return [
    {
      label: 'JustWatch',
      note: 'See which streaming services have it where you are',
      icon: 'tv',
      href: `https://www.justwatch.com/${JUSTWATCH.has(jw) ? jw : 'us'}/search?q=${q(title.title)}`,
    },
  ];
}
