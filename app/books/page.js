import { redirect } from 'next/navigation';
import { SECTIONS } from '@/lib/genres';

// /books opens on its first genre tab
export default function BooksPage() {
  redirect(`/books/${SECTIONS.books.defaultGenre}`);
}
