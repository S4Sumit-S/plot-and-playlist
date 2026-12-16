import GenrePage from '@/components/genre/GenrePage';
import { redirect } from 'next/navigation';
import { SECTIONS, DESCRIPTIONS, regionOf } from '@/lib/genres';

export async function generateMetadata({ params, searchParams }) {
  const [{ genre }, sp] = await Promise.all([params, searchParams]);
  const entry = SECTIONS.movies.genres.find(([g]) => g === genre);
  if (!entry) return {};
  const bolly = regionOf(sp.region) === 'bollywood';
  return {
    title: `${bolly ? 'Bollywood ' : ''}${entry[1]} ${SECTIONS.movies.label}`,
    description: DESCRIPTIONS[genre]?.movies,
  };
}

export default async function MoviesGenrePage({ params, searchParams }) {
  const [{ genre }, sp] = await Promise.all([params, searchParams]);
  // The old "Bollywood & Indian" tab is now the Bollywood switch on every tab.
  if (genre === 'indian') redirect(`/movies/${SECTIONS.movies.defaultGenre}?region=bollywood`);
  return (
    <GenrePage section="movies" genre={genre} showAll={sp.view === 'all'} count={sp.n} region={sp.region} />
  );
}
