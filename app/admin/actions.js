'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/session';
import { db } from '@/lib/db';
import { syncMetadata, keysFromEnv } from '@/db/sync-metadata';
import { invalidateCatalog } from '@/services/catalog';
import {
  titleInput,
  formToInput,
  createTitle,
  updateTitle,
  deleteTitle,
  importTitle,
  findExisting,
} from '@/services/admin-catalog';
import { bookByIsbn, screenDetails, omdbById, tvmazeById } from '@/lib/metadata-sources';

const refresh = () => revalidatePath('/', 'layout');
const fieldErrors = (err) => Object.fromEntries(err.issues.map((i) => [i.path[0] ?? 'form', i.message]));

/** Create or update a title. Used with useActionState, so it returns errors instead of throwing. */
export async function saveTitle(id, _prev, formData) {
  await requireAdmin();
  const parsed = titleInput.safeParse(formToInput(formData));
  if (!parsed.success)
    return { errors: fieldErrors(parsed.error), values: formToInput(formData), n: Date.now() };
  let slugId = id;
  if (id) await updateTitle(id, parsed.data);
  else slugId = (await createTitle(parsed.data)).id;
  refresh();
  redirect(`/admin/titles/${slugId}?saved=1`);
}

export async function removeTitle(id, formData) {
  await requireAdmin();
  if (formData.get('confirm') !== 'yes') redirect(`/admin/titles/${id}?error=confirm`);
  await deleteTitle(id);
  refresh();
  redirect('/admin/titles?deleted=1');
}

/** Look up one title right now on Open Library, TVmaze, OMDb or TMDB (fills only empty fields). */
export async function fetchDetails(id) {
  await requireAdmin();
  const r = await syncMetadata(db, { ids: [id], keys: keysFromEnv(), delayMs: 0 });
  invalidateCatalog();
  refresh();
  const query = r.failed
    ? `error=lookup&msg=${encodeURIComponent(r.errors[0] || 'Lookup failed')}`
    : r.updated
      ? 'fetched=1'
      : 'nothingnew=1';
  redirect(`/admin/titles/${id}?${query}`);
}

/** Sync a batch from the admin overview, staying within ~25 seconds per click. */
export async function syncBatch(formData) {
  await requireAdmin();
  const retry = formData.get('retry') === 'on';
  const r = await syncMetadata(db, {
    limit: 40,
    retry,
    keys: keysFromEnv(),
    deadline: Date.now() + 25_000,
    delayMs: 1000,
  });
  invalidateCatalog();
  refresh();
  redirect(
    `/admin?synced=${r.checked}&updated=${r.updated}&failed=${r.failed}${r.errors[0] ? `&msg=${encodeURIComponent(r.errors[0])}` : ''}`,
  );
}

const candidateSchema = z.object({
  sourceKey: z.string().max(80),
  type: z.enum(['BOOK', 'MOVIE', 'SERIES']),
  title: z.string().min(1).max(200),
  creator: z.string().max(200).optional().default(''),
  year: z.preprocess((v) => (v ? Number(v) : null), z.number().int().nullable()),
  coverUrl: z.string().max(500).optional().nullable(),
  synopsis: z.string().max(4000).optional().nullable(),
  openLibraryId: z.string().max(40).optional().nullable(),
  isbn: z.string().max(20).optional().nullable(),
  tmdbId: z.preprocess((v) => (v ? Number(v) : null), z.number().int().nullable()),
  imdbId: z.string().max(16).optional().nullable(),
  tvmazeId: z.preprocess((v) => (v ? Number(v) : null), z.number().int().nullable()),
  imdbRating: z.preprocess((v) => (v ? Number(v) : null), z.number().nullable()),
  genre: z.string(),
});

/** Import one search result from the Import page. */
export async function importCandidate(formData) {
  await requireAdmin();
  const c = candidateSchema.parse(Object.fromEntries(formData.entries()));
  const existing = await findExisting(c);
  if (existing) redirect(`/admin/titles/${existing.id}?exists=1`);

  let full = { ...c };
  const keys = keysFromEnv();
  try {
    if (c.sourceKey.startsWith('imdb:') && c.imdbId && keys.omdb) {
      // OMDb search results are short: fetch plot, director and rating
      const o = await omdbById(c.imdbId, keys.omdb);
      if (o) full = { ...full, ...o };
    } else if (c.sourceKey.startsWith('tvmaze:') && c.tvmazeId) {
      // TVmaze: add the show's creators, plus the IMDb rating when OMDb is set up
      const tv = await tvmazeById(c.tvmazeId);
      if (tv) full = { ...full, ...tv };
      if (full.imdbId && keys.omdb) {
        const o = await omdbById(full.imdbId, keys.omdb).catch(() => null);
        if (o) full.imdbRating = o.imdbRating;
      }
    } else if (c.type !== 'BOOK' && c.tmdbId && keys.tmdb) {
      const d = await screenDetails(c.type === 'SERIES' ? 'tv' : 'movie', c.tmdbId, keys.tmdb);
      if (d) full = { ...full, creator: d.creator || full.creator, synopsis: d.synopsis || full.synopsis };
    }
    if (c.type === 'BOOK' && c.isbn) {
      const b = await bookByIsbn(c.isbn);
      if (b?.synopsis) full.synopsis = b.synopsis;
    }
  } catch {
    // Details are a bonus; import with what we have
  }
  const { id } = await importTitle(full, c.genre);
  refresh();
  redirect(`/admin/titles/${id}?imported=1`);
}

/** Import a book by ISBN. */
export async function importIsbn(formData) {
  await requireAdmin();
  const isbn = String(formData.get('isbn') || '').replace(/[^0-9Xx]/g, '');
  const genre = String(formData.get('genre') || 'drama');
  if (isbn.length !== 10 && isbn.length !== 13) redirect('/admin/import?error=isbn');
  let book;
  try {
    book = await bookByIsbn(isbn);
  } catch (e) {
    redirect(`/admin/import?error=network&msg=${encodeURIComponent(e.message)}`);
  }
  if (!book) redirect('/admin/import?error=notfound');
  const existing = await findExisting(book);
  if (existing) redirect(`/admin/titles/${existing.id}?exists=1`);
  const { id } = await importTitle(book, genre);
  refresh();
  redirect(`/admin/titles/${id}?imported=1`);
}
