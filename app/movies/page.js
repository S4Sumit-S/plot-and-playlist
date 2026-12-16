import { redirect } from 'next/navigation';
import { SECTIONS, regionOf, regionQuery } from '@/lib/genres';

// /movies opens on its first genre tab (keeping the Bollywood switch if it's on)
export default async function MoviesPage({ searchParams }) {
  const { region } = await searchParams;
  redirect(`/movies/${SECTIONS.movies.defaultGenre}${regionQuery(regionOf(region))}`);
}
