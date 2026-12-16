import { searchTitles, GENRE_LABELS } from '@/services/catalog';

// GET /api/search?q=dune  →  up to 8 matching titles for the header search box
export async function GET(request) {
  const q = (new URL(request.url).searchParams.get('q') || '').slice(0, 80);
  const results = (await searchTitles(q)).map((t) => ({
    id: t.id,
    slug: t.slug,
    title: t.title,
    creator: t.creator,
    type: t.type,
    colors: t.colors,
    coverUrl: t.coverUrl,
    genres: t.genres.slice(0, 2).map((g) => GENRE_LABELS[g]),
  }));
  return Response.json({ results });
}
