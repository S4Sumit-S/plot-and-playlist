import GenrePage from '@/components/genre/GenrePage';
import { SECTIONS, DESCRIPTIONS } from '@/lib/genres';

export async function generateMetadata({ params }) {
  const { genre } = await params;
  const entry = SECTIONS.books.genres.find(([g]) => g === genre);
  if (!entry) return {};
  return {
    title: `${entry[1]} ${SECTIONS.books.label}`,
    description: DESCRIPTIONS[genre]?.books,
  };
}

export default async function BooksGenrePage({ params, searchParams }) {
  const [{ genre }, sp] = await Promise.all([params, searchParams]);
  return <GenrePage section="books" genre={genre} showAll={sp.view === 'all'} count={sp.n} />;
}
