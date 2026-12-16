/** "The Hitchhiker's Guide to the Galaxy" → "the-hitchhikers-guide-to-the-galaxy" */
export function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

/** Adds -2, -3… until the slug isn't in `taken` (a Set). */
export function uniqueSlug(base, taken) {
  let slug = base || 'title';
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  taken.add(slug);
  return slug;
}
